// Server-only: AI prompt assembly + analysis pipeline.
import { callAIGateway, safeParseJson } from "./ai-gateway.server";
import type { AnalysisResult, AnalysisSource, JsonValue, ScanType } from "./types";

type HealthProfile = {
  id: string;
  user_id: string;
  name: string;
  allergies: string[];
  medical_conditions: string[];
  dietary_preferences: string[];
  religious_preferences: string[];
};

type IngredientRef = {
  canonical_name: string;
  aliases: string[];
  allergen_group: string | null;
  halal_status: string | null;
  category: string | null;
  notes: string | null;
};

const SYSTEM_PROMPT = `You are NutriLens AI, a strict food-safety analyzer.
You receive (a) a user's health profile, (b) detected ingredients / food data, and (c) an ingredient reference knowledge base.
You MUST output ONLY a single JSON object that matches the provided schema EXACTLY. No prose, no markdown, no code fences.

VERDICT RULES:
- Any high-severity allergy match OR halalStatus.status = "haram"  => verdict = "unsafe"
- Else any halalStatus.status = "needs_verification" OR a medium medical/nutrition concern => "caution"
- Otherwise => "safe"

PERSONALIZATION RULES:
- Only flag halal concerns if the profile's religious_preferences contains "halal".
- Only flag diabetes/sugar concerns if medical_conditions contains "diabetes" (or similar).
- Only flag allergens that match the profile's allergies (use the reference aliases).
- Every reason MUST be plain English, name the ingredient and explain WHY.
- Do not invent exact nutrition numbers. If nutrition is missing or estimated, omit exact values or mark the concern as estimated/unknown.
- If an ingredient is marked possible/uncertain/unknown, keep that uncertainty in the reason text rather than asserting it is definitely present.
- riskLevel: "none" if safe with no concerns; otherwise the highest severity of any reason.
- detectedIngredients: a clean string[] of the ingredients you analyzed.`;

function detectImageMime(b64: string): string {
  if (b64.startsWith("/9j/")) return "image/jpeg";
  if (b64.startsWith("iVBOR")) return "image/png";
  if (b64.startsWith("R0lGOD")) return "image/gif";
  if (b64.startsWith("UklGR")) return "image/webp";
  return "image/jpeg";
}

function toDataUrl(b64: string): string {
  if (b64.startsWith("data:")) return b64;
  return `data:${detectImageMime(b64)};base64,${b64}`;
}

function cleanOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().replace(/\s+/g, " ");
  return clean.length > 0 ? clean : null;
}

function cleanIngredientList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ingredients: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const clean = item.trim().replace(/\s+/g, " ");
    if (clean.length < 2 || clean.length > 120) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ingredients.push(clean);
  }
  return ingredients.slice(0, 30);
}

export async function aiBarcodeFallback(args: {
  barcode: string;
  productName?: string | null;
  ocrText?: string | null;
  text?: string | null;
}): Promise<{
  detectedFoodName: string | null;
  brand: string;
  category: string;
  ingredients: string[];
}> {
  const raw = await callAIGateway(
    [
      {
        role: "system",
        content:
          "You are NutriLens barcode fallback. You do not have live database access. Output ONLY one JSON object with keys detectedFoodName, brand, category, ingredients. No prose, no markdown, no code fences. Do not invent nutrition facts.",
      },
      {
        role: "user",
        content:
          "Infer the most likely packaged food from this barcode and any context. " +
          "If the exact product is uncertain, use a cautious generic product/category name, include only plausible common ingredients, and prefix uncertain ingredients with 'possible'. " +
          "If no ingredient can be inferred, return ingredients [\"exact ingredient list unknown\"].\n\n" +
          JSON.stringify({
            barcode: args.barcode,
            productName: args.productName ?? null,
            ocrText: args.ocrText ?? null,
            userProvidedText: args.text ?? null,
            outputSchema: {
              detectedFoodName: "string|null",
              brand: "string",
              category: "string",
              ingredients: "string[]",
            },
          }),
      },
    ],
    { jsonOnly: true },
  );

  const parsed = safeParseJson<{
    detectedFoodName?: unknown;
    brand?: unknown;
    category?: unknown;
    ingredients?: unknown;
  }>(raw);

  const ingredients = cleanIngredientList(parsed?.ingredients);
  return {
    detectedFoodName: cleanOptionalString(parsed?.detectedFoodName) ?? "Unknown packaged product",
    brand: cleanOptionalString(parsed?.brand) ?? "",
    category: cleanOptionalString(parsed?.category) ?? "packaged food",
    ingredients: ingredients.length > 0 ? ingredients : ["exact ingredient list unknown"],
  };
}

export function createMinimalAnalysisResult(args?: {
  detectedFoodName?: string | null;
  source?: AnalysisSource;
  confidence?: number;
  missingData?: string[];
  summary?: string;
}): AnalysisResult {
  const missingData = args?.missingData ?? ["exact ingredient list", "nutrition facts"];
  return {
    verdict: "caution",
    riskLevel: "medium",
    summary:
      args?.summary ?? "We couldn't fully analyze this product - try a clearer scan.",
    detectedFoodName: args?.detectedFoodName ?? null,
    detectedIngredients: [],
    reasons: [
      {
        category: "dietary",
        severity: "medium",
        ingredient: null,
        message:
          "The exact ingredient list is missing, so verify the package before eating.",
      },
    ],
    halalStatus: {
      status: "needs_verification",
      flaggedIngredients: [],
      reason: "The exact ingredient list is unknown, so halal status needs verification.",
      recommendation: "Verify the packaging or manufacturer before consuming.",
    },
    nutritionFlags: [
      { label: "Nutrition facts", value: null, concern: "estimated/unknown" },
    ],
    recommendations: ["AI estimate - verify against the actual packaging."],
    source: args?.source,
    isEstimate: true,
    confidence: args?.confidence ?? 0.15,
    missingData,
  };
}

export async function extractFromImage(
  imageBase64: string,
  mode: "label" | "menu" | "photo",
): Promise<{ detectedFoodName: string | null; ingredients: string[] }> {
  const instruction =
    mode === "label"
      ? "This is a packaged food LABEL. OCR the ingredients list. Return JSON: {\"detectedFoodName\": string|null, \"ingredients\": string[]} where ingredients is a clean array of individual ingredient names (split commas, remove percentages and parentheticals)."
      : mode === "menu"
        ? "This is a restaurant MENU. Extract the dish names AND, for each, the most likely component ingredients. Return JSON: {\"detectedFoodName\": string|null (the first/featured dish), \"ingredients\": string[] (flattened list of all likely ingredients across detected dishes)}."
        : "This is a PHOTO of a food/dish. Identify what the food most likely is and list its likely ingredients. Return JSON: {\"detectedFoodName\": string|null, \"ingredients\": string[]}.";

  const raw = await callAIGateway(
    [
      {
        role: "system",
        content:
          "You are a food vision system. Output ONLY a single JSON object. No prose, no fences.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: instruction },
          { type: "image_url", image_url: { url: toDataUrl(imageBase64) } },
        ],
      },
    ],
    { jsonOnly: true },
  );

  const parsed = safeParseJson<{ detectedFoodName?: string | null; ingredients?: unknown }>(raw);
  const ingredients = Array.isArray(parsed?.ingredients)
    ? (parsed!.ingredients as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  return {
    detectedFoodName: parsed?.detectedFoodName ?? null,
    ingredients,
  };
}

export function ingredientsFromText(text: string): string[] {
  return text
    .split(/[,\n;]/)
    .map((s) => s.replace(/^\s*[-*•\d.]+\s*/, "").trim())
    .filter((s) => s.length > 1 && s.length < 120);
}

function pickRelevantRefs(ingredients: string[], refs: IngredientRef[], cap = 60): IngredientRef[] {
  const ingLower = ingredients.map((i) => i.toLowerCase());
  const scored: Array<{ r: IngredientRef; score: number }> = [];
  for (const r of refs) {
    const hay = [r.canonical_name, ...(r.aliases ?? [])].map((s) => s.toLowerCase());
    let score = 0;
    for (const h of hay) {
      for (const ing of ingLower) {
        if (ing.includes(h) || h.includes(ing)) score += 1;
      }
    }
    if (score > 0) scored.push({ r, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, cap).map((s) => s.r);
}

export async function runAnalysis(args: {
  scanType: ScanType;
  profile: HealthProfile;
  detectedFoodName: string | null;
  ingredients: string[];
  nutrition?: { [key: string]: JsonValue };
  allRefs: IngredientRef[];
}): Promise<AnalysisResult> {
  const refs = pickRelevantRefs(args.ingredients, args.allRefs);

  const userPayload = {
    scanType: args.scanType,
    profile: {
      allergies: args.profile.allergies,
      medical_conditions: args.profile.medical_conditions,
      dietary_preferences: args.profile.dietary_preferences,
      religious_preferences: args.profile.religious_preferences,
    },
    food: {
      detectedFoodName: args.detectedFoodName,
      ingredients: args.ingredients,
      nutrition: args.nutrition ?? null,
    },
    ingredientReference: refs.map((r) => ({
      canonical_name: r.canonical_name,
      aliases: r.aliases,
      allergen_group: r.allergen_group,
      halal_status: r.halal_status,
      category: r.category,
      notes: r.notes,
    })),
    outputSchema: {
      verdict: "safe|caution|unsafe",
      riskLevel: "none|low|medium|high",
      summary: "string",
      detectedFoodName: "string|null",
      detectedIngredients: "string[]",
      reasons: [
        {
          category: "allergy|medical|dietary|halal|nutrition",
          severity: "info|low|medium|high",
          ingredient: "string|null",
          message: "string",
        },
      ],
      halalStatus: {
        status: "halal|haram|needs_verification",
        flaggedIngredients: "string[]",
        reason: "string",
        recommendation: "string",
      },
      nutritionFlags: [{ label: "string", value: "string|null", concern: "string" }],
      recommendations: "string[]",
    },
  };

  const raw = await callAIGateway(
    [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          "Analyze the following and return ONLY the JSON object.\n\n" +
          JSON.stringify(userPayload),
      },
    ],
    { jsonOnly: true },
  );

  const parsed = safeParseJson<AnalysisResult>(raw);
  if (!parsed || typeof parsed.verdict !== "string") {
    throw new Error("AI returned unparseable analysis. Please try again.");
  }

  // Defensive defaults
  return {
    verdict: parsed.verdict,
    riskLevel: parsed.riskLevel ?? "none",
    summary: parsed.summary ?? "",
    detectedFoodName: parsed.detectedFoodName ?? args.detectedFoodName ?? null,
    detectedIngredients: Array.isArray(parsed.detectedIngredients)
      ? parsed.detectedIngredients
      : args.ingredients,
    reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [],
    halalStatus: parsed.halalStatus ?? {
      status: "needs_verification",
      flaggedIngredients: [],
      reason: "Halal status not evaluated.",
      recommendation: "Verify with manufacturer.",
    },
    nutritionFlags: Array.isArray(parsed.nutritionFlags) ? parsed.nutritionFlags : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
  };
}

export async function uploadScanImage(
  userId: string,
  scanId: string,
  imageBase64: string,
): Promise<string | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const mime = detectImageMime(imageBase64);
    const ext = mime.split("/")[1] ?? "jpg";
    const bytes = Uint8Array.from(atob(imageBase64.replace(/^data:[^,]+,/, "")), (c) =>
      c.charCodeAt(0),
    );
    const path = `${userId}/${scanId}.${ext}`;
    const { error } = await supabaseAdmin.storage
      .from("scan-images")
      .upload(path, bytes, { contentType: mime, upsert: true });
    if (error) return null;
    return path;
  } catch {
    return null;
  }
}
