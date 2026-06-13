import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import type { ScanType } from "@/lib/nutrilens/types";

const STEPS: Record<ScanType, string[]> = {
  barcode: [
    "Looking up the product…",
    "Reading the ingredients…",
    "Checking against your profile…",
    "Finalizing your verdict…",
  ],
  label: [
    "Reading the image…",
    "Extracting ingredients…",
    "Checking your allergies & halal needs…",
    "Finalizing your verdict…",
  ],
  photo: [
    "Reading the image…",
    "Extracting ingredients…",
    "Checking your allergies & halal needs…",
    "Finalizing your verdict…",
  ],
  menu: [
    "Reading the image…",
    "Extracting ingredients…",
    "Checking your allergies & halal needs…",
    "Finalizing your verdict…",
  ],
  recipe: [
    "Parsing your ingredients…",
    "Checking against your profile…",
    "Finalizing your verdict…",
  ],
};

/**
 * Full-screen calming overlay shown while a scan is being analyzed. Positioned
 * absolutely so it fills the MobileFrame (which is `relative` + clipped). The
 * caption rotates through scanType-aware steps roughly every 1.2s.
 */
export function AnalyzingOverlay({ scanType }: { scanType: ScanType }) {
  const steps = STEPS[scanType] ?? STEPS.label;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setStep((s) => Math.min(s + 1, steps.length - 1));
    }, 1200);
    return () => window.clearInterval(id);
  }, [steps.length]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-background/95 backdrop-blur-sm px-8 text-center animate-in fade-in duration-300"
      style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}
    >
      <div className="relative flex items-center justify-center">
        <span className="absolute inline-flex h-24 w-24 rounded-full bg-primary/15 motion-safe:animate-ping" />
        <span className="absolute inline-flex h-20 w-20 rounded-full bg-primary/20 motion-safe:animate-pulse" />
        <span className="relative inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
          <Sparkles className="h-7 w-7 motion-safe:animate-pulse" strokeWidth={2.25} />
        </span>
      </div>

      <div className="space-y-2">
        <p
          key={step}
          className="text-base font-semibold text-foreground animate-in fade-in slide-in-from-bottom-1 duration-300"
        >
          {steps[step]}
        </p>
        <p className="text-xs text-muted-foreground">This usually takes a few seconds.</p>
      </div>

      <div className="flex items-center gap-1.5" aria-hidden="true">
        {steps.map((_, i) => (
          <span
            key={i}
            className={
              "h-1.5 rounded-full transition-all duration-300 " +
              (i <= step ? "w-5 bg-primary" : "w-1.5 bg-muted")
            }
          />
        ))}
      </div>
    </div>
  );
}
