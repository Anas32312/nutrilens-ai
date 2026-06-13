import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { useActiveProfile } from "@/lib/active-profile";
import { analyzeFood } from "@/lib/nutrilens/nutrilens.functions";
import { AnalyzingOverlay } from "@/components/nutrilens/AnalyzingOverlay";
import { BarcodeCameraScanner } from "@/components/nutrilens/BarcodeCameraScanner";
import { Camera, AlertCircle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/scan/barcode")({
  component: BarcodeScan,
});

function BarcodeScan() {
  const navigate = useNavigate();
  const { activeProfileId } = useActiveProfile();
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAnalyze(code: string) {
    if (!activeProfileId) {
      toast.error("Pick a health profile first.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { scanId } = await analyzeFood({
        data: { profileId: activeProfileId, scanType: "barcode", barcode: code },
      });
      navigate({ to: "/result/$id", params: { id: scanId } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Scan failed";
      setError(msg);
      toast.error(msg);
      setLoading(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    runAnalyze(barcode);
  }

  function openCamera() {
    if (!activeProfileId) {
      toast.error("Pick a health profile first.");
      return;
    }
    setError(null);
    setScanning(true);
  }

  function onDetected(code: string) {
    setScanning(false);
    setBarcode(code);
    // Auto-analyze the scanned code.
    runAnalyze(code);
  }

  function onUnavailable(reason: "denied" | "no-camera" | "error") {
    setScanning(false);
    if (reason === "denied") {
      toast.error("Camera permission denied. You can type the barcode instead.");
    } else if (reason === "no-camera") {
      toast.error("No camera available. Type the barcode instead.");
    }
  }

  return (
    <MobileFrame>
      <PageHeader title="Scan barcode" subtitle="Scan with the camera or type the digits" />
      <main className="flex-1 px-5 py-5 space-y-4 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        {scanning ? (
          <BarcodeCameraScanner
            onDetected={onDetected}
            onClose={() => setScanning(false)}
            onUnavailable={onUnavailable}
          />
        ) : (
          <>
            <Button type="button" className="w-full h-12" onClick={openCamera}>
              <Camera className="w-4 h-4 mr-2" />
              Scan with camera
            </Button>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or enter it manually
              <span className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <Input
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="e.g. 5449000000996"
                aria-label="Barcode number"
                value={barcode}
                onChange={(e) => {
                  setBarcode(e.target.value.replace(/[^0-9]/g, ""));
                  if (error) setError(null);
                }}
                className="text-lg h-14 tracking-wider text-center"
              />
              <Button
                type="submit"
                disabled={loading || barcode.length < 8}
                className="w-full h-12"
              >
                {loading ? "Analyzing…" : "Analyze"}
              </Button>
            </form>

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

            <p className="text-xs text-muted-foreground text-center">
              We check saved products, Open Food Facts, then a labeled AI estimate if needed.
            </p>
          </>
        )}
      </main>

      {loading ? <AnalyzingOverlay scanType="barcode" /> : null}
    </MobileFrame>
  );
}
