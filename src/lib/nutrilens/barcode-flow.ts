// Pure, dependency-injected barcode resolution flow.
//
// This is the 3-tier "find the product" logic used by analyzeFood's barcode
// branch, extracted so it can be unit-tested deterministically without the
// server-fn runtime, Supabase auth, the DB, or any network/AI credits.
//
// IMPORTANT: this module changes NO public contract. It does not touch the
// AnalysisResult type, the analyzeFood signature, applySafetyDowngrade, RLS,
// or migrations. analyzeFood calls resolveBarcodeProduct and spreads the
// result into the exact same local variables it used before.
import type { AnalysisResult, AnalysisSource, JsonValue } from "./types";
import type { OffProduct, ProductCacheSource } from "./openfoodfacts.server";

export type CachedBarcodeRow = {
  name: string | null;
  brand: string | null;
  ingredients: unknown;
  nutrition: unknown;
  image_url: string | null;
  source: ProductCacheSource | string | null;
} | null;

/** Dependencies injected by analyzeFood (real) or the tests (mocked). */
export type BarcodeFlowDeps = {
  /** Read the products cache row for this barcode (RLS-scoped client). */
  getCachedProduct: (barcode: string) => Promise<CachedBarcodeRow>;
  /** Open Food Facts lookup. May throw — the flow swallows it to null. */
  fetchOpenFoodFacts: (barcode: string) => Promise<OffProduct | null>;
  /** Persist a fetched/inferred product into the cache (best-effort). */
  upsertProductCache: (
    barcode: string,
    product: OffProduct,
    source?: ProductCacheSource,
  ) => Promise<void>;
  /** Lovable AI Gateway fallback for unknown barcodes. May throw. */
  aiBarcodeFallback: (args: { barcode: string; text?: string | null }) => Promise<{
    detectedFoodName: string | null;
    brand: string;
    category: string;
    ingredients: string[];
  }>;
  /** Builds a friendly minimal caution result when nothing else worked. */
  createMinimalAnalysisResult: (args?: {
    detectedFoodName?: string | null;
    source?: AnalysisSource;
    confidence?: number;
    missingData?: string[];
    summary?: string;
  }) => AnalysisResult;
  estimateBarcodeConfidence: (args: {
    detectedFoodName: string | null;
    brand: string;
    category: string;
    ingredients: string[];
    hasTextContext: boolean;
  }) => number;
  normalizeNutrition: (value: unknown) => { [key: string]: JsonValue };
};

/**
 * The gathered product data + provenance from the barcode flow. analyzeFood
 * takes this and (when `result` is null) runs the real analysis against the
 * active profile; when `result` is already set (AI/analysis unavailable) it
 * uses that friendly minimal result directly.
 */
export type BarcodeFlowOutcome = {
  detectedFoodName: string | null;
  ingredients: string[];
  nutrition: { [key: string]: JsonValue } | undefined;
  source: AnalysisSource | undefined;
  isEstimate: boolean;
  confidence: number | undefined;
  missingData: string[] | undefined;
  /** Partial input_data fields the flow knows about (source, product subobj). */
  inputData: { [key: string]: JsonValue };
  /**
   * Pre-built result. Set ONLY when the product couldn't be resolved enough to
   * analyze (AI fallback threw) — a minimal caution estimate. Otherwise null,
   * meaning "proceed to runAnalysis with the gathered ingredients".
   */
  result: AnalysisResult | null;
};

/**
 * Tier 1: products cache → Tier 2: Open Food Facts → Tier 3: AI fallback.
 * Never throws for "product not found": an unknown barcode always lands in the
 * AI fallback, and if that throws too, it returns a minimal caution result.
 */
export async function resolveBarcodeProduct(
  barcode: string,
  text: string | null,
  deps: BarcodeFlowDeps,
): Promise<BarcodeFlowOutcome> {
  const inputData: { [key: string]: JsonValue } = { barcode };

  // ---- Tier 1: products cache --------------------------------------------
  const cached = await deps.getCachedProduct(barcode);
  if (cached && Array.isArray(cached.ingredients) && cached.ingredients.length > 0) {
    const cacheSource = cached.source;
    const isEstimate = cacheSource === "ai_fallback";
    inputData.source = "database";
    inputData.product = {
      name: cached.name ?? "Unknown product",
      brand: cached.brand ?? "",
      imageUrl: cached.image_url ?? null,
      source: cacheSource,
    };
    return {
      detectedFoodName: cached.name ?? "Unknown product",
      ingredients: cached.ingredients as string[],
      nutrition: deps.normalizeNutrition(cached.nutrition),
      source: "database",
      isEstimate,
      confidence: isEstimate ? 0.35 : undefined,
      missingData: isEstimate ? ["nutrition facts", "exact ingredient list"] : undefined,
      inputData,
      result: null,
    };
  }

  // ---- Tier 2: Open Food Facts -------------------------------------------
  let product: OffProduct | null = null;
  try {
    product = await deps.fetchOpenFoodFacts(barcode);
  } catch {
    product = null;
  }

  if (product) {
    await deps.upsertProductCache(barcode, product);
    inputData.source = "open_food_facts";
    inputData.product = {
      name: product.name,
      brand: product.brand,
      imageUrl: product.imageUrl,
      source: "open_food_facts",
    };
    return {
      detectedFoodName: product.name,
      ingredients: product.ingredients,
      nutrition: product.nutrition,
      source: "open_food_facts",
      isEstimate: false,
      confidence: undefined,
      missingData: undefined,
      inputData,
      result: null,
    };
  }

  // ---- Tier 3: AI fallback (Lovable AI Gateway) --------------------------
  const source: AnalysisSource = "ai_fallback";
  const missingData = ["nutrition facts", "exact ingredient list"];
  inputData.source = source;

  try {
    const fallback = await deps.aiBarcodeFallback({ barcode, text: text ?? null });
    const confidence = deps.estimateBarcodeConfidence({
      detectedFoodName: fallback.detectedFoodName,
      brand: fallback.brand,
      category: fallback.category,
      ingredients: fallback.ingredients,
      hasTextContext: !!text,
    });

    const inferred: OffProduct = {
      name: fallback.detectedFoodName ?? "Unknown packaged product",
      brand: fallback.brand,
      ingredients: fallback.ingredients,
      nutrition: {},
      imageUrl: null,
    };
    await deps.upsertProductCache(barcode, inferred, "ai_fallback");

    inputData.product = {
      name: inferred.name,
      brand: inferred.brand,
      imageUrl: inferred.imageUrl,
      category: fallback.category,
      source: "ai_fallback",
    };
    return {
      detectedFoodName: inferred.name,
      ingredients: inferred.ingredients,
      nutrition: inferred.nutrition,
      source,
      isEstimate: true,
      confidence,
      missingData,
      inputData,
      result: null,
    };
  } catch {
    // Gateway threw (429/500/network) — never dead-end. Friendly minimal result.
    const confidence = 0.1;
    return {
      detectedFoodName: `Barcode ${barcode}`,
      ingredients: [],
      nutrition: undefined,
      source,
      isEstimate: true,
      confidence,
      missingData,
      inputData,
      result: deps.createMinimalAnalysisResult({
        detectedFoodName: `Barcode ${barcode}`,
        source,
        confidence,
        missingData,
      }),
    };
  }
}
