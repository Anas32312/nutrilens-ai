import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MobileFrame({
  children,
  className,
  withTabBar = true,
}: {
  children: ReactNode;
  className?: string;
  withTabBar?: boolean;
}) {
  return (
    <div className="min-h-screen w-full bg-device-bg flex items-stretch sm:items-center justify-center sm:py-6">
      <div
        className={cn(
          "relative w-full max-w-[430px] min-h-screen sm:min-h-[calc(100vh-3rem)] sm:rounded-3xl sm:shadow-2xl bg-background overflow-hidden flex flex-col",
          "sm:border sm:border-border",
          className,
        )}
        style={{ paddingBottom: withTabBar ? "calc(5rem + env(safe-area-inset-bottom))" : undefined }}
      >
        {children}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <header
      className="sticky top-0 z-20 bg-background/85 backdrop-blur-md border-b border-border px-5 pt-5 pb-3"
      style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight truncate">{title}</h1>
          {subtitle ? (
            <p className="text-sm text-muted-foreground truncate">{subtitle}</p>
          ) : null}
        </div>
        {right}
      </div>
    </header>
  );
}
