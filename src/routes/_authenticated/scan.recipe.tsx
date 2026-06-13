import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useActiveProfile } from "@/lib/active-profile";
import { analyzeFood } from "@/lib/nutrilens/nutrilens.functions";
import { AnalyzingOverlay } from "@/components/nutrilens/AnalyzingOverlay";
import { AlertCircle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/scan/recipe")({
  component: RecipeScan,
});

function RecipeScan() {
  const navigate = useNavigate();
  const { activeProfileId } = useActiveProfile();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAnalyze() {
    if (!activeProfileId) return toast.error("Pick a health profile first.");
    setError(null);
    setLoading(true);
    try {
      const { scanId } = await analyzeFood({
        data: { profileId: activeProfileId, scanType: "recipe", text },
      });
      navigate({ to: "/result/$id", params: { id: scanId } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Scan failed";
      setError(msg);
      toast.error(msg);
      setLoading(false);
    }
  }

  return (
    <MobileFrame>
      <PageHeader title="Paste a recipe" subtitle="One ingredient per line, or comma-separated" />
      <main className="flex-1 px-5 py-5 space-y-4 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        <Textarea
          rows={12}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          placeholder="e.g.&#10;200g flour&#10;100g sugar&#10;2 eggs&#10;peanut oil"
          className="min-h-[280px] text-sm"
          aria-label="Recipe ingredients"
        />
        <Button
          className="w-full h-12"
          disabled={loading || text.trim().length < 3}
          onClick={onAnalyze}
        >
          {loading ? "Analyzing…" : "Analyze"}
        </Button>

        {error ? (
          <Card className="p-4 border-destructive/30 bg-destructive/5">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground">Couldn't analyze that</p>
                <p className="text-muted-foreground mt-0.5">{error}</p>
              </div>
            </div>
          </Card>
        ) : null}
      </main>

      {loading ? <AnalyzingOverlay scanType="recipe" /> : null}
    </MobileFrame>
  );
}
