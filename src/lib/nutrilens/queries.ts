import { supabase } from "@/integrations/supabase/client";
import type { AnalysisResult } from "./types";

export type HealthProfileRow = {
  id: string;
  user_id: string;
  name: string;
  allergies: string[];
  medical_conditions: string[];
  dietary_preferences: string[];
  religious_preferences: string[];
  is_default: boolean;
  created_at: string;
};

export async function listHealthProfiles(): Promise<HealthProfileRow[]> {
  const { data, error } = await supabase
    .from("health_profiles")
    .select("*")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as HealthProfileRow[];
}

export type ScanRow = {
  id: string;
  scan_type: "barcode" | "label" | "menu" | "recipe" | "photo";
  verdict: "safe" | "caution" | "unsafe" | null;
  result: AnalysisResult;
  input_data: Record<string, unknown>;
  created_at: string;
  profile_id: string | null;
};

export async function listScans(): Promise<ScanRow[]> {
  const { data, error } = await supabase
    .from("scans")
    .select("id,scan_type,verdict,result,input_data,created_at,profile_id")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as unknown as ScanRow[];
}

export async function getScan(id: string): Promise<ScanRow | null> {
  const { data, error } = await supabase
    .from("scans")
    .select("id,scan_type,verdict,result,input_data,created_at,profile_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ScanRow) ?? null;
}
