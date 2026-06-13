import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { z } from "zod";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { useActiveProfile } from "@/lib/active-profile";
import { analyzeFood } from "@/lib/nutrilens/nutrilens.functions";
import { compressImage } from "@/lib/nutrilens/image";
import { AnalyzingOverlay } from "@/components/nutrilens/AnalyzingOverlay";
import { Camera, Upload, AlertCircle } from "lucide-react";

const search = z.object({
  type: z.enum(["label", "menu", "photo"]).default("label"),
});

export const Route = createFileRoute("/_authenticated/scan/camera")({
  validateSearch: search,
  component: CameraScan,
});

const TITLES: Record<"label" | "menu" | "photo", { title: string; sub: string }> = {
  label: { title: "Ingredient label", sub: "Snap the ingredients panel" },
  menu: { title: "Menu", sub: "Snap a restaurant menu" },
  photo: { title: "Food photo", sub: "A photo of the dish" },
};

const MAX_BYTES = 12 * 1024 * 1024;

function CameraScan() {
  const { type } = useSearch({ from: "/_authenticated/scan/camera" });
  const navigate = useNavigate();
  const { activeProfileId } = useActiveProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    // Reset the input so picking the same file again re-fires onChange.
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_BYTES) {
      toast.error("Image too large (max 12 MB).");
      return;
    }
    setError(null);
    setPreparing(true);
    try {
      const b64 = await compressImage(f);
      setBase64(b64);
      // Preview the compressed JPEG so the user sees what we actually send.
      setPreview(`data:image/jpeg;base64,${b64}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't read that image.");
    } finally {
      setPreparing(false);
    }
  }

  async function onAnalyze() {
    if (!activeProfileId) return toast.error("Pick a health profile first.");
    if (!base64) return;
    setError(null);
    setLoading(true);
    try {
      const { scanId } = await analyzeFood({
        data: { profileId: activeProfileId, scanType: type, imageBase64: base64 },
      });
      navigate({ to: "/result/$id", params: { id: scanId } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Scan failed";
      setError(msg);
      toast.error(msg);
      setLoading(false);
    }
  }

  const t = TITLES[type as "label" | "menu" | "photo"];

  return (
    <MobileFrame>
      <PageHeader title={t.title} subtitle={t.sub} />
      <main className="flex-1 px-5 py-5 space-y-4 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        <button
          type="button"
          className="aspect-[3/4] w-full rounded-2xl border-2 border-dashed border-border bg-muted/40 flex items-center justify-center overflow-hidden transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          onClick={() => fileRef.current?.click()}
          aria-label="Take or choose a photo"
        >
          {preview ? (
            <img
              src={preview}
              alt="Selected photo preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-muted-foreground p-6">
              <Camera className="w-10 h-10 mx-auto mb-3" />
              <p className="text-sm">Tap to take or choose a photo</p>
            </div>
          )}
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={onPick}
        />

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            className="h-12"
            onClick={() => fileRef.current?.click()}
            disabled={preparing}
          >
            <Upload className="w-4 h-4 mr-2" />
            {preparing ? "Preparing…" : preview ? "Change" : "Choose"}
          </Button>
          <Button className="h-12" disabled={!base64 || loading || preparing} onClick={onAnalyze}>
            {loading ? "Analyzing…" : "Analyze"}
          </Button>
        </div>

        {error ? (
          <Card className="p-4 border-destructive/30 bg-destructive/5">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground">Couldn't analyze that</p>
                <p className="text-muted-foreground mt-0.5">{error}</p>
                <p className="text-muted-foreground mt-1">
                  Try a clearer photo, then tap Analyze again.
                </p>
              </div>
            </div>
          </Card>
        ) : null}
      </main>

      {loading ? <AnalyzingOverlay scanType={type} /> : null}
    </MobileFrame>
  );
}
