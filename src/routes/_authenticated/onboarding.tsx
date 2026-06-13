import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ALLERGIES,
  Chip,
  ChipSection,
  DIET,
  DiseaseSelector,
  RELIGIOUS,
  toggle,
} from "@/components/nutrilens/HealthPreferenceSelectors";

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const [allergies, setAllergies] = useState<string[]>([]);
  const [diseases, setDiseases] = useState<string[]>([]);
  const [diet, setDiet] = useState<string[]>([]);
  const [religious, setReligious] = useState<string[]>([]);
  const [skipReligious, setSkipReligious] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("health_profiles").select("id").limit(1);
      if (data && data.length > 0) navigate({ to: "/home" });
    })();
  }, [navigate]);

  async function onFinish() {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const { error } = await supabase.from("health_profiles").insert({
        user_id: u.user.id,
        name: "Me",
        allergies,
        medical_conditions: diseases,
        dietary_preferences: diet,
        religious_preferences: skipReligious ? [] : religious,
        is_default: true,
      });
      if (error) throw error;
      navigate({ to: "/home" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
      setSaving(false);
    }
  }

  return (
    <MobileFrame withTabBar={false}>
      <PageHeader title="Set up your profile" subtitle="So we can analyze food for YOU" />
      <main className="flex-1 px-5 py-5 space-y-7 overflow-y-auto overscroll-contain">
        <ChipSection
          title="Allergies & intolerances"
          hint="Tap all that apply. We'll flag these in every scan."
          items={ALLERGIES}
          selected={allergies}
          onToggle={(v) => setAllergies(toggle(allergies, v))}
        />

        <DiseaseSelector
          selected={diseases}
          onChange={setDiseases}
          onSuggestAllergies={(extra) => {
            setAllergies((prev) => [...new Set([...prev, ...extra])]);
            toast.success(`Added related: ${extra.join(", ")}`);
          }}
        />

        <ChipSection
          title="Dietary preferences"
          hint="Optional"
          items={DIET}
          selected={diet}
          onToggle={(v) => setDiet(toggle(diet, v))}
        />

        {/* Religious — clearly optional with skip toggle */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Religious dietary rules{" "}
                <span className="text-muted-foreground font-normal">(optional)</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Skip if you only care about allergies & health.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSkipReligious((s) => !s);
                if (!skipReligious) setReligious([]);
              }}
              className={cn(
                "text-xs px-3 py-1.5 rounded-full border transition shrink-0 active:scale-[0.98]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                skipReligious
                  ? "bg-muted text-muted-foreground border-border"
                  : "bg-card text-foreground border-border hover:border-primary/40",
              )}
            >
              {skipReligious ? "Skipped" : "Skip"}
            </button>
          </div>
          {!skipReligious && (
            <div className="flex flex-wrap gap-2 mt-3">
              {RELIGIOUS.map((it) => (
                <Chip
                  key={it}
                  on={religious.includes(it)}
                  onClick={() => setReligious(toggle(religious, it))}
                >
                  {it}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </main>

      <div
        className="sticky bottom-0 bg-background border-t border-border p-4 space-y-2"
        style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
          <span>
            {allergies.length} allergies · {diseases.length} conditions
          </span>
          {diet.length + religious.length > 0 && (
            <span>
              {diet.length} diet · {religious.length} religious
            </span>
          )}
        </div>
        <Button className="w-full h-12 text-base" onClick={onFinish} disabled={saving}>
          {saving ? "Saving…" : "Finish"}
        </Button>
      </div>
    </MobileFrame>
  );
}
