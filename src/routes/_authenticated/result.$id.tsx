import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { EmptyState, LoadingSkeleton, ReasonRow, VerdictHero } from "@/components/nutrilens-ui";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getScan, type ScanRow } from "@/lib/nutrilens/queries";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AlertTriangle, Home, Share2, ScanLine } from "lucide-react";
import type { AnalysisResult, Verdict } from "@/lib/nutrilens/types";

export const Route = createFileRoute("/_authenticated/result/$id")({
  component: ResultPage,
});

function ResultPage() {
  const { id } = useParams({ from: "/_authenticated/result/$id" });
  const q = useQuery({ queryKey: ["scan", id], queryFn: () => getScan(id) });

  return (
    <MobileFrame>
      <PageHeader title="Result" />
      <main className="flex-1 px-5 py-5 space-y-4 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        {q.isLoading ? (
          <>
            <LoadingSkeleton className="h-44" />
            <LoadingSkeleton className="h-48" />
          </>
        ) : q.isError ? (
          <EmptyState
            icon={Home}
            title="Couldn't load this scan"
            description="Something went wrong fetching the result."
            action={
              <Button variant="outline" onClick={() => q.refetch()}>
                Try again
              </Button>
            }
          />
        ) : !q.data ? (
          <EmptyState
            icon={Home}
            title="Scan not found"
            description="This result may have been removed or the link is wrong."
            action={
              <Button asChild>
                <Link to="/home">Go home</Link>
              </Button>
            }
          />
        ) : (
          <ResultBody scan={q.data} />
        )}
      </main>
    </MobileFrame>
  );
}

function ResultBody({ scan }: { scan: ScanRow }) {
  const result = scan.result;
  useVerdictHaptics(result.verdict);

  return (
    <>
      <VerdictHero result={result} />

      <EstimateBanner scan={scan} result={result} />

      <ScannedImageCard scan={scan} />

      {result.reasons.length > 0 ? (
        <Stagger index={1}>
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-1">Why</h2>
            <div className="divide-y divide-border -mx-1">
              {result.reasons.map((r, i) => (
                <ReasonRow key={i} reason={r} />
              ))}
            </div>
          </Card>
        </Stagger>
      ) : null}

      <Stagger index={2}>
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-2">Halal status</h2>
          <div className="flex items-center justify-between gap-3">
            <span
              className={cn(
                "inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold capitalize",
                result.halalStatus.status === "halal" && "bg-halal text-halal-foreground",
                result.halalStatus.status === "haram" && "bg-haram text-haram-foreground",
                result.halalStatus.status === "needs_verification" &&
                  "bg-verify text-verify-foreground",
              )}
            >
              {result.halalStatus.status.replace("_", " ")}
            </span>
            {result.halalStatus.flaggedIngredients.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                {result.halalStatus.flaggedIngredients.length} flagged
              </span>
            ) : null}
          </div>
          <p className="text-sm text-foreground/85 mt-3">{result.halalStatus.reason}</p>
          {result.halalStatus.recommendation ? (
            <p className="text-xs text-muted-foreground mt-2">
              {result.halalStatus.recommendation}
            </p>
          ) : null}
        </Card>
      </Stagger>

      {result.nutritionFlags.length > 0 ? (
        <Stagger index={3}>
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-2">Nutrition flags</h2>
            <ul className="space-y-2">
              {result.nutritionFlags.map((n, i) => (
                <li key={i} className="text-sm">
                  <span className="font-medium">{n.label}</span>
                  {n.value ? <span className="text-muted-foreground"> · {n.value}</span> : null}
                  <div className="text-xs text-muted-foreground">{n.concern}</div>
                </li>
              ))}
            </ul>
          </Card>
        </Stagger>
      ) : null}

      {result.recommendations.length > 0 ? (
        <Stagger index={4}>
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-2">Recommendations</h2>
            <ul className="space-y-1.5 list-disc pl-5 text-sm">
              {result.recommendations.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </Card>
        </Stagger>
      ) : null}

      {result.detectedIngredients.length > 0 ? (
        <Stagger index={5}>
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-2">Detected ingredients</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {result.detectedIngredients.join(", ")}
            </p>
          </Card>
        </Stagger>
      ) : null}

      <div className="grid grid-cols-2 gap-3 pt-2">
        <ShareButton result={result} />
        <Button asChild variant="outline" className="h-11">
          <Link to="/scan">
            <ScanLine className="w-4 h-4 mr-2" />
            Scan another
          </Link>
        </Button>
      </div>
    </>
  );
}

function EstimateBanner({ scan, result }: { scan: ScanRow; result: AnalysisResult }) {
  const input = scan.input_data as {
    source?: unknown;
    isEstimate?: unknown;
    confidence?: unknown;
    product?: { source?: unknown };
  };
  const inputSource = typeof input?.source === "string" ? input.source : result.source;
  const productSource =
    typeof input?.product?.source === "string" ? input.product.source : null;
  const source = productSource === "ai_fallback" ? productSource : inputSource;
  const isEstimate =
    result.isEstimate === true || input?.isEstimate === true || source === "ai_fallback";
  if (!isEstimate) return null;

  const confidence =
    typeof result.confidence === "number"
      ? result.confidence
      : typeof input?.confidence === "number"
        ? input.confidence
        : null;
  const message =
    source === "ai_fallback"
      ? "AI-estimated \u2014 this product wasn't in our database."
      : "AI-estimated \u2014 verify against the actual packaging.";

  return (
    <Stagger index={0}>
      <div className="flex items-start gap-3 rounded-lg border border-verify/40 bg-verify/20 px-4 py-3 text-verify-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug">{message}</p>
          {confidence !== null ? (
            <p className="mt-1 text-xs text-verify-foreground/75">
              {Math.round(confidence * 100)}% confidence
            </p>
          ) : null}
        </div>
      </div>
    </Stagger>
  );
}

/** Short staggered fade/slide-in wrapper for result cards. */
function Stagger({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <div
      className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 duration-500 fill-mode-both"
      style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}
    >
      {children}
    </div>
  );
}

const VERDICT_LABEL: Record<Verdict, string> = {
  safe: "SAFE",
  caution: "CAUTION",
  unsafe: "UNSAFE",
};

function ShareButton({ result }: { result: AnalysisResult }) {
  function buildSummary() {
    const food = result.detectedFoodName ? ` (${result.detectedFoodName})` : "";
    return `NutriLens verdict: ${VERDICT_LABEL[result.verdict]}${food} — ${result.summary}`;
  }

  async function onShare() {
    const text = buildSummary();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "NutriLens AI", text });
      } catch (err) {
        // User cancelled the share sheet — not an error worth surfacing.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
      return;
    }
    // Fallback: copy to clipboard.
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Couldn't share on this device.");
    }
  }

  return (
    <Button onClick={onShare} className="h-11" aria-label="Share this result">
      <Share2 className="w-4 h-4 mr-2" />
      Share
    </Button>
  );
}

/**
 * Renders the scanned image: a signed URL for private scan-images (label/menu/
 * photo), or the public product image for barcode scans. Hidden if unavailable.
 */
function ScannedImageCard({ scan }: { scan: ScanRow }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const input = scan.input_data as {
    imagePath?: string;
    product?: { imageUrl?: string | null };
  };
  const imagePath = input?.imagePath;
  const productImageUrl = input?.product?.imageUrl ?? null;

  useEffect(() => {
    let active = true;
    setUrl(null);
    setFailed(false);

    if (imagePath) {
      supabase.storage
        .from("scan-images")
        .createSignedUrl(imagePath, 120)
        .then(({ data, error }) => {
          if (!active) return;
          if (error || !data?.signedUrl) setFailed(true);
          else setUrl(data.signedUrl);
        })
        .catch(() => active && setFailed(true));
    } else if (productImageUrl) {
      setUrl(productImageUrl);
    }
    return () => {
      active = false;
    };
  }, [imagePath, productImageUrl]);

  if (failed || (!imagePath && !productImageUrl) || !url) return null;

  return (
    <Stagger index={0}>
      <Card className="overflow-hidden p-0">
        <img
          src={url}
          alt="Scanned item"
          className="w-full max-h-64 object-cover"
          onError={() => setFailed(true)}
        />
      </Card>
    </Stagger>
  );
}

/** Fire a one-shot vibration matching the verdict, where supported. */
function useVerdictHaptics(verdict: Verdict) {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    try {
      if (verdict === "safe") navigator.vibrate(30);
      else if (verdict === "caution") navigator.vibrate([40, 60, 40]);
      else navigator.vibrate([60, 80, 60, 80]); // unsafe: longer double-buzz
    } catch {
      // ignore unsupported
    }
  }, [verdict]);
}
