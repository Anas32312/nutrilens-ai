// Frozen AnalysisResult contract (mirrors 00_SHARED_CONTRACT).
// Client-safe: types only, no server imports.

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | { [key: string]: JsonValue }
  | JsonValue[];

export type Verdict = "safe" | "caution" | "unsafe";
export type RiskLevel = "none" | "low" | "medium" | "high";
export type ReasonCategory = "allergy" | "medical" | "dietary" | "halal" | "nutrition";
export type Severity = "info" | "low" | "medium" | "high";
export type HalalStatus = "halal" | "haram" | "needs_verification";
export type ScanType = "barcode" | "label" | "menu" | "recipe" | "photo";
export type AnalysisSource = "database" | "open_food_facts" | "ai_fallback";

export type AnalysisReason = {
  category: ReasonCategory;
  severity: Severity;
  ingredient?: string | null;
  message: string;
};

export type AnalysisResult = {
  verdict: Verdict;
  riskLevel: RiskLevel;
  summary: string;
  detectedFoodName?: string | null;
  detectedIngredients: string[];
  reasons: AnalysisReason[];
  halalStatus: {
    status: HalalStatus;
    flaggedIngredients: string[];
    reason: string;
    recommendation: string;
  };
  nutritionFlags: Array<{ label: string; value?: string | null; concern: string }>;
  recommendations: string[];
  source?: AnalysisSource;
  isEstimate?: boolean;
  confidence?: number;
  missingData?: string[];
};

export type LookupBarcodeResult = {
  found: boolean;
  product?: {
    name: string;
    brand: string;
    ingredients: string[];
    nutrition: { [key: string]: JsonValue };
    imageUrl: string | null;
  };
};

export type AnalyzeFoodResponse = { scanId: string; result: AnalysisResult };
