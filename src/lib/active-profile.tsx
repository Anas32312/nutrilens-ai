import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Ctx = {
  activeProfileId: string | null;
  setActiveProfileId: (id: string | null) => void;
};

const ActiveProfileContext = createContext<Ctx | null>(null);
const KEY = "nutrilens.activeProfileId";

export function ActiveProfileProvider({ children }: { children: ReactNode }) {
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(KEY);
      if (v) setActiveProfileIdState(v);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      activeProfileId,
      setActiveProfileId: (id) => {
        setActiveProfileIdState(id);
        try {
          if (id) localStorage.setItem(KEY, id);
          else localStorage.removeItem(KEY);
        } catch {
          // ignore
        }
      },
    }),
    [activeProfileId],
  );

  return <ActiveProfileContext.Provider value={value}>{children}</ActiveProfileContext.Provider>;
}

export function useActiveProfile() {
  const ctx = useContext(ActiveProfileContext);
  if (!ctx) throw new Error("useActiveProfile must be used inside ActiveProfileProvider");
  return ctx;
}
