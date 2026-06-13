// Server-only helper: Open Food Facts API + product cache upsert.
import type { AnalysisSource, JsonValue } from "./types";

export type ProductCacheSource = Exclude<AnalysisSource, "database">;

export type OffProduct = {
  name: string;
  brand: string;
  ingredients: string[];
  nutrition: { [key: string]: JsonValue };
  imageUrl: string | null;
};

function cleanIngredients(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .replace(/_/g, "")
    .split(/[,;()]/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter((s) => s.length > 1 && s.length < 80);
}

export async function fetchOpenFoodFacts(barcode: string): Promise<OffProduct | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
  const res = await fetch(url, { headers: { "User-Agent": "NutriLens-AI/1.0" } });
  if (!res.ok) return null;
  const json = (await res.json()) as { status?: number; product?: Record<string, unknown> };
  if (json.status !== 1 || !json.product) return null;
  const p = json.product as Record<string, unknown>;

  const ingredientsArr = Array.isArray(p.ingredients)
    ? (p.ingredients as Array<{ text?: string }>).map((i) => i.text ?? "").filter(Boolean)
    : [];
  const ingredients =
    ingredientsArr.length > 0
      ? ingredientsArr
      : cleanIngredients((p.ingredients_text as string) ?? (p.ingredients_text_en as string));

  const nutriments = (p.nutriments as Record<string, JsonValue>) ?? {};
  const num = (v: unknown): JsonValue =>
    typeof v === "number" || typeof v === "string" || typeof v === "boolean" ? v : null;
  const nutrition: { [key: string]: JsonValue } = {
    energy_kcal_100g: num(nutriments["energy-kcal_100g"]),
    sugars_100g: num(nutriments["sugars_100g"]),
    salt_100g: num(nutriments["salt_100g"]),
    fat_100g: num(nutriments["fat_100g"]),
    saturated_fat_100g: num(nutriments["saturated-fat_100g"]),
    proteins_100g: num(nutriments["proteins_100g"]),
    fiber_100g: num(nutriments["fiber_100g"]),
    nutriscore_grade: num(p.nutriscore_grade),
  };

  return {
    name: (p.product_name as string) || (p.generic_name as string) || "Unknown product",
    brand: (p.brands as string) || "",
    ingredients,
    nutrition,
    imageUrl:
      (p.image_front_url as string) || (p.image_url as string) || null,
  };
}

export async function upsertProductCache(
  barcode: string,
  product: OffProduct,
  source: ProductCacheSource = "open_food_facts",
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("products").upsert(
    {
      barcode,
      name: product.name,
      brand: product.brand,
      ingredients: product.ingredients,
      nutrition: product.nutrition,
      image_url: product.imageUrl,
      source,
    },
    { onConflict: "barcode" },
  );
}
