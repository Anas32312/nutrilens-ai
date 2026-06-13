import { Link, useLocation } from "@tanstack/react-router";
import { Home, ScanLine, History, User } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { to: "/home", icon: Home, label: "Home" },
  { to: "/history", icon: History, label: "History" },
  { to: "/profile", icon: User, label: "Profile" },
] as const;

export function BottomTabBar() {
  const { pathname } = useLocation();
  const isHome = pathname === "/home";
  const isHistory = pathname.startsWith("/history");
  const isProfile = pathname.startsWith("/profile");
  const isScan = pathname.startsWith("/scan");
  const states = [isHome, isHistory, isProfile];

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-3 mb-3 relative">
        <div className="bg-card/95 backdrop-blur-md border border-border rounded-3xl shadow-lg h-16 flex items-center justify-around px-2">
          <TabItem {...tabs[0]} active={states[0]} />
          <div className="w-16" />
          <TabItem {...tabs[1]} active={states[1]} />
          <TabItem {...tabs[2]} active={states[2]} />
        </div>
        <Link
          to="/scan"
          aria-label="Scan"
          aria-current={isScan ? "page" : undefined}
          className={cn(
            "absolute left-1/2 -translate-x-1/2 -top-5 w-16 h-16 rounded-full bg-primary text-primary-foreground shadow-xl flex items-center justify-center active:scale-95 transition border-4 border-background",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            isScan && "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
          )}
        >
          <ScanLine className="w-7 h-7" strokeWidth={2.25} />
        </Link>
      </div>
    </nav>
  );
}

function TabItem({
  to,
  icon: Icon,
  label,
  active,
}: {
  to: string;
  icon: typeof Home;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex-1 h-full flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-2xl transition active:scale-[0.97]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
      <span className="text-[10px] font-medium">{label}</span>
    </Link>
  );
}
