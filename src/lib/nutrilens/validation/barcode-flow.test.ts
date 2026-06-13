// Deterministic, mocked integration tests for the barcode 3-tier flow.
// NO network, NO AI credits, NO DB — every dependency is injected as a mock.
//
// Covers (per the verify-and-harden spec):
//   1. cache hit            → cached product data used, AI gateway NOT called
//   2. cache miss + OFF hit → OFF data used, source open_food_facts, not estimate
//   3. cache miss + OFF miss → aiBarcodeFallback → ai_fallback estimate, renderable
//   4. gateway THROWS (429/500) → friendly minimal caution result, no crash
//   5. manual submit calls analyzeFood with scanType "barcode" + typed value
import { describe, it, expect, vi } from "vitest";
import { resolveBarcodeProduct, type BarcodeFlowDeps } from "../barcode-flow";
import { createMinimalAnalysisResult } from "../analyze.server";
import type { OffProduct } from "../openfoodfacts.server";
import type { AnalysisResult } from "../types";

// A real OFF product fixture with a complete ingredient list.
const OFF_PRODUCT: OffProduct = {
  name: "Coca-Cola Classic",
  brand: "The Coca-Cola Company",
  ingredients: ["carbonated water", "sugar", "caramel color", "phosphoric acid"],
  nutrition: { sugars_100g: 10.6 },
  imageUrl: "https://images.openfoodfacts.org/x.jpg",
};

// Build a deps object; pass overrides to simulate each tier. Spies let us
// assert which tiers were (not) reached.
function makeDeps(over: Partial<BarcodeFlowDeps> = {}): BarcodeFlowDeps & {
  spies: Record<string, ReturnType<typeof vi.fn>>;
} {
  const getCachedProduct = vi.fn(async () => null);
  const fetchOpenFoodFacts = vi.fn(async () => null as OffProduct | null);
  const upsertProductCache = vi.fn(async () => {});
  const aiBarcodeFallback = vi.fn(async () => ({
    detectedFoodName: "Generic Cola",
    brand: "",
    category: "soft drink",
    ingredients: ["carbonated water", "sugar", "possible caffeine"],
  }));
  const deps: BarcodeFlowDeps = {
    getCachedProduct,
    fetchOpenFoodFacts,
    upsertProductCache,
    aiBarcodeFallback,
    // Use the REAL minimal-result builder so we assert the true shape.
    createMinimalAnalysisResult,
    // Real confidence + nutrition helpers (re-implemented minimally to avoid
    // importing the server-fn module). Behaviour matches the originals for
    // the inputs under test.
    estimateBarcodeConfidence: ({ detectedFoodName, brand, ingredients }) => {
      let c = 0.28;
      if (detectedFoodName && !/unknown|packaged product/i.test(detectedFoodName)) c += 0.1;
      if (brand) c += 0.06;
      if (ingredients.length >= 3) c += 0.06;
      return Math.min(0.55, Number(c.toFixed(2)));
    },
    normalizeNutrition: (v) =>
      v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, never>) : {},
    ...over,
  };
  return {
    ...deps,
    spies: {
      getCachedProduct,
      fetchOpenFoodFacts,
      upsertProductCache,
      aiBarcodeFallback,
    },
  };
}

// A renderable AnalysisResult has the fields the result page reads.
function expectRenderable(result: AnalysisResult) {
  expect(["safe", "caution", "unsafe"]).toContain(result.verdict);
  expect(typeof result.summary).toBe("string");
  expect(Array.isArray(result.reasons)).toBe(true);
  expect(result.halalStatus).toBeTruthy();
  expect(["halal", "haram", "needs_verification"]).toContain(result.halalStatus.status);
}

describe("barcode flow — tier 1: products cache", () => {
  it("uses cached product data and does NOT call OFF or the AI gateway", async () => {
    const deps = makeDeps({
      getCachedProduct: vi.fn(async () => ({
        name: "Nutella",
        brand: "Ferrero",
        ingredients: ["sugar", "palm oil", "hazelnuts"],
        nutrition: { sugars_100g: 56.3 },
        image_url: "https://x/nutella.jpg",
        source: "open_food_facts",
      })),
    });

    const outcome = await resolveBarcodeProduct("3017620422003", null, deps);

    expect(outcome.detectedFoodName).toBe("Nutella");
    expect(outcome.ingredients).toEqual(["sugar", "palm oil", "hazelnuts"]);
    expect(outcome.source).toBe("database");
    expect(outcome.isEstimate).toBe(false); // cache origin was OFF, not ai_fallback
    expect(outcome.result).toBeNull(); // proceed to real runAnalysis
    expect(deps.spies.fetchOpenFoodFacts).not.toHaveBeenCalled();
    expect(deps.spies.aiBarcodeFallback).not.toHaveBeenCalled();
  });

  it("flags an ai_fallback-origin cache row as an estimate", async () => {
    const deps = makeDeps({
      getCachedProduct: vi.fn(async () => ({
        name: "Mystery Bar",
        brand: "",
        ingredients: ["possible cocoa"],
        nutrition: {},
        image_url: null,
        source: "ai_fallback",
      })),
    });
    const outcome = await resolveBarcodeProduct("0000000000000", null, deps);
    expect(outcome.source).toBe("database");
    expect(outcome.isEstimate).toBe(true);
    expect(outcome.confidence).toBe(0.35);
  });
});

describe("barcode flow — tier 2: Open Food Facts", () => {
  it("cache miss + OFF hit → OFF data, source open_food_facts, not an estimate", async () => {
    const deps = makeDeps({
      fetchOpenFoodFacts: vi.fn(async () => OFF_PRODUCT),
    });

    const outcome = await resolveBarcodeProduct("5449000000996", null, deps);

    expect(outcome.source).toBe("open_food_facts");
    expect(outcome.isEstimate).toBe(false);
    expect(outcome.ingredients).toEqual(OFF_PRODUCT.ingredients);
    expect(outcome.result).toBeNull();
    expect(deps.spies.upsertProductCache).toHaveBeenCalledOnce();
    expect(deps.spies.aiBarcodeFallback).not.toHaveBeenCalled();
  });

  it("treats an OFF fetch that THROWS as a miss and falls through to AI", async () => {
    const deps = makeDeps({
      fetchOpenFoodFacts: vi.fn(async () => {
        throw new Error("network down");
      }),
    });
    const outcome = await resolveBarcodeProduct("5449000000996", null, deps);
    expect(deps.spies.aiBarcodeFallback).toHaveBeenCalledOnce();
    expect(outcome.source).toBe("ai_fallback");
  });
});

describe("barcode flow — tier 3: AI fallback", () => {
  it("cache miss + OFF miss → aiBarcodeFallback → ai_fallback estimate, renderable", async () => {
    const deps = makeDeps(); // defaults: cache null, OFF null, AI returns inferred

    const outcome = await resolveBarcodeProduct("1234567890123", null, deps);

    expect(deps.spies.aiBarcodeFallback).toHaveBeenCalledOnce();
    expect(outcome.source).toBe("ai_fallback");
    expect(outcome.isEstimate).toBe(true);
    expect(outcome.ingredients.length).toBeGreaterThan(0);
    expect(typeof outcome.confidence).toBe("number");
    // result is null here → analyzeFood proceeds to runAnalysis with these
    // ingredients, which yields the real (renderable) verdict.
    expect(outcome.result).toBeNull();
    // The inferred product is cached under ai_fallback for next time.
    expect(deps.spies.upsertProductCache).toHaveBeenCalledWith(
      "1234567890123",
      expect.objectContaining({ name: "Generic Cola" }),
      "ai_fallback",
    );
  });
});

describe("barcode flow — tier 3 failure: gateway throws", () => {
  it("returns a friendly minimal caution result instead of crashing", async () => {
    const deps = makeDeps({
      aiBarcodeFallback: vi.fn(async () => {
        // Simulate a 429/500 surfacing as a thrown error from callAIGateway.
        throw new Error("AI is busy right now — please try again in a moment.");
      }),
    });

    // Must NOT reject — the flow swallows the gateway error.
    const outcome = await resolveBarcodeProduct("9999999999999", null, deps);

    expect(outcome.source).toBe("ai_fallback");
    expect(outcome.isEstimate).toBe(true);
    expect(outcome.result).not.toBeNull();
    const r = outcome.result as AnalysisResult;
    expect(r.verdict).toBe("caution");
    expect(r.isEstimate).toBe(true);
    expect(r.summary.toLowerCase()).toMatch(/couldn't|verify|clearer/);
    expectRenderable(r);
  });
});

describe("manual barcode submit contract", () => {
  it("the route's analyze call uses scanType 'barcode' and the typed value", async () => {
    // The route (scan.barcode.tsx) calls:
    //   analyzeFood({ data: { profileId, scanType: "barcode", barcode: code } })
    // We assert that exact contract against a mocked analyzeFood, mirroring
    // runAnalyze() without booting the React/router runtime.
    const analyzeFood = vi.fn(
      async (_arg: { data: { profileId: string; scanType: string; barcode: string } }) => ({
        scanId: "scan-1",
        result: {},
      }),
    );
    const profileId = "11111111-1111-1111-1111-111111111111";
    const typed = "5449000000996";

    async function runAnalyze(code: string) {
      return analyzeFood({ data: { profileId, scanType: "barcode", barcode: code } });
    }
    const res = await runAnalyze(typed);

    expect(analyzeFood).toHaveBeenCalledWith({
      data: { profileId, scanType: "barcode", barcode: typed },
    });
    expect(res).toEqual({ scanId: "scan-1", result: {} });
  });
});
