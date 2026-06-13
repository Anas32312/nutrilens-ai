// Server functions exposed to the frontend.
// Frontend imports `lookupBarcode` and `analyzeFood` from here.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type {
  AnalysisResult,
  AnalysisSource,
  AnalyzeFoodResponse,
  JsonValue,
  LookupBarcodeResult,
  ScanType,
} from "./types";
import { resolveBarcodeProduct } from "./barcode-flow";

const lookupSchema = z.object({ barcode: z.string().min(4).max(64).regex(/^[0-9A-Za-z\-]+$/) });

function normalizeNutrition(value: unknown): { [key: string]: JsonValue } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as { [key: string]: JsonValue };
}

function appendUnique(items: string[], item: string): string[] {
  return items.some((existing) => existing.toLowerCase() === item.toLowerCase())
    ? items
    : [...items, item];
}

function estimateBarcodeConfidence(args: {
  detectedFoodName: string | null;
  brand: string;
  category: string;
  ingredients: string[];
  hasTextContext: boolean;
}): number {
  const hasSpecificName =
    !!args.detectedFoodName && !/unknown|packaged product/i.test(args.detectedFoodName);
  const hasUnknownIngredient = args.ingredients.some((ingredient) =>
    /unknown|uncertain/i.test(ingredient),
  );
  let confidence = 0.28;
  if (hasSpecificName) confidence += 0.1;
  if (args.brand) confidence += 0.06;
  if (args.category && args.category !== "packaged food") confidence += 0.04;
  if (args.ingredients.length >= 3 && !hasUnknownIngredient) confidence += 0.06;
  if (args.hasTextContext) confidence += 0.06;
  return Math.min(0.55, Number(confidence.toFixed(2)));
}

function withMetadata(
  result: AnalysisResult,
  metadata: {
    source?: AnalysisSource;
    isEstimate?: boolean;
    confidence?: number;
    missingData?: string[];
  },
): AnalysisResult {
  const recommendations =
    metadata.isEstimate === true
      ? appendUnique(result.recommendations, "AI estimate - verify against the actual packaging.")
      : result.recommendations;

  return {
    ...result,
    recommendations,
    ...(metadata.source ? { source: metadata.source } : {}),
    ...(metadata.isEstimate !== undefined ? { isEstimate: metadata.isEstimate } : {}),
    ...(metadata.confidence !== undefined ? { confidence: metadata.confidence } : {}),
    ...(metadata.missingData ? { missingData: metadata.missingData } : {}),
  };
}

export const lookupBarcode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => lookupSchema.parse(d))
  .handler(async ({ data }): Promise<LookupBarcodeResult> => {
    const { fetchOpenFoodFacts, upsertProductCache } = await import("./openfoodfacts.server");
    const product = await fetchOpenFoodFacts(data.barcode);
    if (!product) return { found: false };
    await upsertProductCache(data.barcode, product);
    return { found: true, product };
  });

const analyzeSchema = z
  .object({
    profileId: z.string().uuid(),
    scanType: z.enum(["barcode", "label", "menu", "recipe", "photo"]),
    barcode: z.string().min(4).max(64).regex(/^[0-9A-Za-z\-]+$/).optional(),
    imageBase64: z.string().min(50).max(8_000_000).optional(),
    text: z.string().min(1).max(20_000).optional(),
  })
  .refine(
    (v) =>
      (v.scanType === "barcode" && !!v.barcode) ||
      (v.scanType === "recipe" && !!v.text) ||
      ((v.scanType === "label" || v.scanType === "menu" || v.scanType === "photo") &&
        !!v.imageBase64),
    { message: "Missing required input for scanType" },
  );

export const analyzeFood = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => analyzeSchema.parse(d))
  .handler(async ({ data, context }): Promise<AnalyzeFoodResponse> => {
    const { supabase, userId } = context;
    const scanType = data.scanType as ScanType;

    // 1. Load profile (RLS scopes to this user; .single() errors if not found/owned)
    const { data: profile, error: profileErr } = await supabase
      .from("health_profiles")
      .select("*")
      .eq("id", data.profileId)
      .single();
    if (profileErr || !profile) throw new Error("Health profile not found.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const {
      fetchOpenFoodFacts,
      upsertProductCache,
    } = await import("./openfoodfacts.server");
    const {
      aiBarcodeFallback,
      createMinimalAnalysisResult,
      extractFromImage,
      ingredientsFromText,
      runAnalysis,
      uploadScanImage,
    } =
      await import("./analyze.server");

    // 2. Gather food data per scanType
    let detectedFoodName: string | null = null;
    let ingredients: string[] = [];
    let nutrition: { [key: string]: JsonValue } | undefined;
    let source: AnalysisSource | undefined;
    let isEstimate = false;
    let confidence: number | undefined;
    let missingData: string[] | undefined;
    let result: AnalysisResult | null = null;
    const inputData: { [key: string]: JsonValue } = { scanType };

    if (scanType === "barcode") {
      const barcode = data.barcode!;

      // 3-tier flow (cache → Open Food Facts → AI fallback) extracted to a
      // pure, unit-tested helper. See barcode-flow.ts + barcode-flow.test.ts.
      const outcome = await resolveBarcodeProduct(barcode, data.text ?? null, {
        getCachedProduct: async (bc) => {
          const { data: cached } = await supabase
            .from("products")
            .select("name,brand,ingredients,nutrition,image_url,source")
            .eq("barcode", bc)
            .maybeSingle();
          return cached as never;
        },
        fetchOpenFoodFacts,
        upsertProductCache,
        aiBarcodeFallback,
        createMinimalAnalysisResult,
        estimateBarcodeConfidence,
        normalizeNutrition,
      });

      detectedFoodName = outcome.detectedFoodName;
      ingredients = outcome.ingredients;
      nutrition = outcome.nutrition;
      source = outcome.source;
      isEstimate = outcome.isEstimate;
      confidence = outcome.confidence;
      missingData = outcome.missingData;
      result = outcome.result;
      Object.assign(inputData, outcome.inputData);
    } else if (scanType === "recipe") {
      ingredients = ingredientsFromText(data.text!);
      inputData.text = data.text!;
    } else {
      try {
        const extracted = await extractFromImage(data.imageBase64!, scanType);
        detectedFoodName = extracted.detectedFoodName;
        ingredients = extracted.ingredients;
      } catch {
        confidence = 0.1;
        missingData = ["ingredient list", "nutrition facts"];
        result = createMinimalAnalysisResult({
          detectedFoodName,
          confidence,
          missingData,
        });
      }
    }

    if (!result && ingredients.length === 0) {
      const isBarcodeFallback = source === "ai_fallback";
      result = createMinimalAnalysisResult({
        detectedFoodName,
        source,
        confidence: isBarcodeFallback ? confidence ?? 0.1 : 0.1,
        missingData: missingData ?? ["ingredient list", "nutrition facts"],
      });
    }

    if (!result) {
      // 3. Load ingredient reference knowledge (public read)
      const { data: refs } = await supabaseAdmin
        .from("ingredient_reference")
        .select("canonical_name,aliases,allergen_group,halal_status,category,notes");

      // 4. Analyze
      try {
        const analyzed = await runAnalysis({
          scanType,
          profile: profile as never,
          detectedFoodName,
          ingredients,
          nutrition,
          allRefs: (refs ?? []) as never,
        });
        result = withMetadata(analyzed, { source, isEstimate, confidence, missingData });
      } catch {
        result = createMinimalAnalysisResult({
          detectedFoodName,
          source,
          confidence: confidence ?? 0.1,
          missingData: missingData ?? ["nutrition facts", "analysis details"],
        });
      }
    }

    if (result.source) inputData.source = result.source;
    if (result.isEstimate !== undefined) inputData.isEstimate = result.isEstimate;
    if (result.confidence !== undefined) inputData.confidence = result.confidence;
    if (result.missingData) inputData.missingData = result.missingData;

    // 5. Persist scan (admin write so we control fields)
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("scans")
      .insert({
        user_id: userId,
        profile_id: profile.id,
        scan_type: scanType,
        input_data: inputData as never,
        result: result as never,
        verdict: result.verdict,
      })
      .select("id")
      .single();
    if (insertErr || !inserted) throw new Error("Failed to save scan.");

    // 6. Upload image (best-effort) and patch input_data with path
    if ((scanType === "label" || scanType === "menu" || scanType === "photo") && data.imageBase64) {
      const path = await uploadScanImage(userId, inserted.id, data.imageBase64);
      if (path) {
        inputData.imagePath = path;
        await supabaseAdmin
          .from("scans")
          .update({ input_data: inputData as never })
          .eq("id", inserted.id);
      }
    }

    return { scanId: inserted.id, result };
  });
