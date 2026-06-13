import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import {
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  XOctagon,
  type LucideIcon,
} from "lucide-react";
import type { AnalysisResult, AnalysisReason, Verdict } from "@/lib/nutrilens/types";

export function VerdictBadge({ verdict, size = "md" }: { verdict: Verdict; size?: "sm" | "md" | "lg" }) {
  const map: Record<Verdict, { label: string; bg: string; fg: string; Icon: LucideIcon }> = {
    safe: { label: "Safe", bg: "bg-safe", fg: "text-safe-foreground", Icon: ShieldCheck },
    caution: { label: "Caution", bg: "bg-caution", fg: "text-caution-foreground", Icon: AlertTriangle },
    unsafe: { label: "Unsafe", bg: "bg-unsafe", fg: "text-unsafe-foreground", Icon: ShieldAlert },
  };
  const { label, bg, fg, Icon } = map[verdict];
  const sizes = {
    sm: "text-xs px-2.5 py-1 gap-1",
    md: "text-sm px-3 py-1.5 gap-1.5",
    lg: "text-base px-4 py-2 gap-2",
  };
  const iconSize = size === "lg" ? "w-5 h-5" : size === "sm" ? "w-3 h-3" : "w-4 h-4";
  return (
    <span className={cn("inline-flex items-center rounded-full font-semibold", bg, fg, sizes[size])}>
      <Icon className={iconSize} strokeWidth={2.5} />
      {label}
    </span>
  );
}

/**
 * Full-bleed verdict hero for the top of the result page. Uses the verdict
 * token as the background with matching foreground, a large icon, the verdict
 * word, and the one-line summary. Tone shifts from reassuring (safe) to serious
 * (unsafe). Animates in on mount (respects prefers-reduced-motion via tw classes).
 */
export function VerdictHero({ result }: { result: AnalysisResult }) {
  const map: Record<
    Verdict,
    { word: string; bg: string; fg: string; sub: string; Icon: LucideIcon; lead: string }
  > = {
    safe: {
      word: "Safe",
      bg: "bg-safe",
      fg: "text-safe-foreground",
      sub: "text-safe-foreground/80",
      Icon: CheckCircle2,
      lead: "Good to go for your profile",
    },
    caution: {
      word: "Caution",
      bg: "bg-caution",
      fg: "text-caution-foreground",
      sub: "text-caution-foreground/80",
      Icon: AlertTriangle,
      lead: "Check the details before eating",
    },
    unsafe: {
      word: "Unsafe",
      bg: "bg-unsafe",
      fg: "text-unsafe-foreground",
      sub: "text-unsafe-foreground/85",
      Icon: XOctagon,
      lead: "Not recommended for your profile",
    },
  };
  const { word, bg, fg, sub, Icon, lead } = map[result.verdict];

  return (
    <div
      className={cn(
        "-mx-5 -mt-5 px-5 pb-7 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 duration-500",
        bg,
        fg,
      )}
      style={{ paddingTop: "calc(2rem + env(safe-area-inset-top))" }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/20 motion-safe:animate-in motion-safe:zoom-in-50 duration-500">
          <Icon className="h-11 w-11" strokeWidth={2.25} />
        </div>
        <div>
          <div className="text-3xl font-bold tracking-tight">{word}</div>
          <div className={cn("text-xs font-medium uppercase tracking-wide mt-0.5", sub)}>{lead}</div>
        </div>
        {result.detectedFoodName ? (
          <div className="text-sm font-semibold">{result.detectedFoodName}</div>
        ) : null}
        <p className={cn("text-sm leading-relaxed max-w-[34ch]", sub)}>{result.summary}</p>
      </div>
    </div>
  );
}

export function ResultCard({ result }: { result: AnalysisResult }) {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Detected</div>
          <div className="text-lg font-semibold truncate">
            {result.detectedFoodName ?? "Unknown food"}
          </div>
        </div>
        <VerdictBadge verdict={result.verdict} size="lg" />
      </div>
      <p className="text-sm leading-relaxed text-foreground/90">{result.summary}</p>
    </Card>
  );
}

const sevColor: Record<AnalysisReason["severity"], string> = {
  info: "bg-muted text-muted-foreground",
  low: "bg-safe/20 text-safe-foreground",
  medium: "bg-caution/30 text-caution-foreground",
  high: "bg-unsafe/20 text-unsafe-foreground",
};

const catLabel: Record<AnalysisReason["category"], string> = {
  allergy: "Allergy",
  medical: "Medical",
  dietary: "Diet",
  halal: "Halal",
  nutrition: "Nutrition",
};

export function ReasonRow({ reason }: { reason: AnalysisReason }) {
  return (
    <div className="flex gap-3 py-3 border-b border-border last:border-0">
      <div className="flex-shrink-0 flex flex-col items-center gap-1 w-16">
        <span className={cn("text-[10px] font-bold uppercase px-2 py-0.5 rounded-full", sevColor[reason.severity])}>
          {reason.severity}
        </span>
        <span className="text-[10px] text-muted-foreground">{catLabel[reason.category]}</span>
      </div>
      <div className="flex-1 min-w-0">
        {reason.ingredient ? (
          <div className="text-sm font-semibold">{reason.ingredient}</div>
        ) : null}
        <p className="text-sm text-foreground/85 leading-snug">{reason.message}</p>
      </div>
    </div>
  );
}

export function ScanTypeCard({
  icon: Icon,
  title,
  description,
  to,
  primary = false,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  to: string;
  primary?: boolean;
}) {
  return (
    <a
      href={to}
      className={cn(
        "block p-4 rounded-2xl border min-h-[88px] transition active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        primary
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-card border-border hover:border-primary/40",
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0",
            primary ? "bg-primary-foreground/15" : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-base">{title}</div>
          <div className={cn("text-xs mt-0.5", primary ? "text-primary-foreground/80" : "text-muted-foreground")}>
            {description}
          </div>
        </div>
      </div>
    </a>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
        <Icon className="w-7 h-7 text-muted-foreground" />
      </div>
      <h3 className="font-semibold text-base mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-5 max-w-xs">{description}</p>
      {action}
    </div>
  );
}

export function LoadingSkeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted", className)} />;
}
