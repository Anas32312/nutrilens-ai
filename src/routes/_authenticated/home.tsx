import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { ScanTypeCard, EmptyState, LoadingSkeleton, VerdictBadge } from "@/components/nutrilens-ui";
import { Barcode, Camera, Utensils, BookOpen, Image as ImageIcon, ChevronDown, Sparkles, Clock } from "lucide-react";
import { listHealthProfiles, listScans } from "@/lib/nutrilens/queries";
import { useActiveProfile } from "@/lib/active-profile";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/home")({
  component: HomePage,
});

function HomePage() {
  const navigate = useNavigate();
  const { activeProfileId, setActiveProfileId } = useActiveProfile();

  const profilesQ = useQuery({ queryKey: ["health_profiles"], queryFn: listHealthProfiles });
  const scansQ = useQuery({ queryKey: ["scans", "recent"], queryFn: listScans });

  // Redirect to onboarding if no profiles
  useEffect(() => {
    if (profilesQ.data && profilesQ.data.length === 0) {
      navigate({ to: "/onboarding" });
    }
  }, [profilesQ.data, navigate]);

  // Ensure activeProfileId is valid
  useEffect(() => {
    if (!profilesQ.data || profilesQ.data.length === 0) return;
    const exists = profilesQ.data.some((p) => p.id === activeProfileId);
    if (!exists) {
      const def = profilesQ.data.find((p) => p.is_default) ?? profilesQ.data[0];
      setActiveProfileId(def.id);
    }
  }, [profilesQ.data, activeProfileId, setActiveProfileId]);

  const active = profilesQ.data?.find((p) => p.id === activeProfileId);
  const recent = scansQ.data?.slice(0, 5) ?? [];

  return (
    <MobileFrame>
      <PageHeader
        title="NutriLens"
        subtitle="Scan to know if it's safe for you"
        right={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label={`Active profile: ${active?.name ?? "none"}. Switch profile`}
                className="inline-flex items-center gap-1.5 bg-accent text-accent-foreground px-3 py-1.5 rounded-full text-sm min-h-[36px] max-w-[180px] transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span className="truncate">{active?.name ?? "Profile"}</span>
                <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {profilesQ.data?.map((p) => (
                <DropdownMenuItem key={p.id} onSelect={() => setActiveProfileId(p.id)}>
                  {p.name} {p.is_default ? "· default" : ""}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem asChild>
                <Link to="/profile">Manage profiles…</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <main className="flex-1 px-5 py-5 space-y-6 overflow-y-auto">
        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Scan something</h2>
          <div className="grid grid-cols-2 gap-3">
            <ScanTypeCard icon={Barcode} title="Barcode" description="Packaged products" to="/scan/barcode" primary />
            <ScanTypeCard icon={Camera} title="Label" description="Ingredient panel" to="/scan/camera?type=label" />
            <ScanTypeCard icon={Utensils} title="Menu" description="Restaurant menus" to="/scan/camera?type=menu" />
            <ScanTypeCard icon={ImageIcon} title="Photo" description="A finished dish" to="/scan/camera?type=photo" />
            <ScanTypeCard icon={BookOpen} title="Recipe" description="Paste ingredients" to="/scan/recipe" />
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Recent scans</h2>
            <Link to="/history" className="text-xs text-primary font-medium">See all</Link>
          </div>
          {scansQ.isLoading ? (
            <div className="space-y-2">
              <LoadingSkeleton className="h-16" />
              <LoadingSkeleton className="h-16" />
            </div>
          ) : recent.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No scans yet"
              description="Your scan history will appear here."
              action={
                <Button asChild>
                  <Link to="/scan">Try your first scan</Link>
                </Button>
              }
            />
          ) : (
            <ul className="space-y-2">
              {recent.map((s) => (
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
                        {s.scan_type} · {new Date(s.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    {s.verdict ? <VerdictBadge verdict={s.verdict} size="sm" /> : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </MobileFrame>
  );
}
