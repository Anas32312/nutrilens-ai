import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { EmptyState, LoadingSkeleton, VerdictBadge } from "@/components/nutrilens-ui";
import { Clock, AlertCircle } from "lucide-react";
import { listScans } from "@/lib/nutrilens/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/history")({
  component: HistoryPage,
});

function HistoryPage() {
  const q = useQuery({ queryKey: ["scans", "all"], queryFn: listScans });

  return (
    <MobileFrame>
      <PageHeader title="History" subtitle="Everything you've scanned" />
      <main className="flex-1 px-5 py-5 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        {q.isLoading ? (
          <div className="space-y-2">
            <LoadingSkeleton className="h-16" />
            <LoadingSkeleton className="h-16" />
            <LoadingSkeleton className="h-16" />
          </div>
        ) : q.isError ? (
          <Card className="p-5 text-center space-y-3 mt-6">
            <AlertCircle className="w-7 h-7 mx-auto text-muted-foreground" />
            <div>
              <p className="font-medium text-sm">Couldn't load your history</p>
              <p className="text-sm text-muted-foreground mt-0.5">Check your connection and try again.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => q.refetch()}>
              Try again
            </Button>
          </Card>
        ) : (q.data ?? []).length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No scans yet"
            description="Try your first scan to see results here."
            action={<Button asChild><Link to="/scan">Scan now</Link></Button>}
          />
        ) : (
          <ul className="space-y-2">
            {q.data!.map((s) => (
              <li key={s.id}>
                <Link
                  to="/result/$id"
                  params={{ id: s.id }}
                  className="flex items-center gap-3 p-3 bg-card rounded-2xl border border-border active:scale-[0.99] transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">
                      {s.result?.detectedFoodName ?? s.scan_type.toUpperCase()}
                    </div>
                    <div className="text-[11px] text-muted-foreground capitalize">
                      {s.scan_type} · {new Date(s.created_at).toLocaleString()}
                    </div>
                  </div>
                  {s.verdict ? <VerdictBadge verdict={s.verdict} size="sm" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </MobileFrame>
  );
}
