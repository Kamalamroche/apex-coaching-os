import type { ShownBrand } from "@apex/core";
import { outboxLabel } from "@apex/core";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { useStore } from "../data/StoreContext";
import type { LiveStore } from "../data/supabaseStore";

export interface AppInfo {
  mode: "demo" | "live";
  coachName: string;
  clientName: string;
  /** Live mode only. */
  signOut?: () => void;
  /** Client app, live: the trainer's brand (or their gym's). Null = plain APEX. */
  brand?: ShownBrand | null;
}

const DEMO: AppInfo = { mode: "demo", coachName: "Kamal", clientName: "Priya Sharma" };
const AppContext = createContext<AppInfo>(DEMO);

export const AppInfoProvider = ({ info, children }: { info: AppInfo; children: ReactNode }) => (
  <AppContext.Provider value={info}>{children}</AppContext.Provider>
);

export const useAppInfo = (): AppInfo => useContext(AppContext);

export type StoreStatus = ReturnType<LiveStore["status"]>;

/** Loading / ready / no-program / error for the live store; always "ready" in the demo. */
export function useStoreStatus(): { status: StoreStatus; error: string | null } {
  const store = useStore() as Partial<LiveStore> & ReturnType<typeof useStore>;
  const status = useSyncExternalStore(store.subscribe, () => store.status?.() ?? "ready");
  return { status, error: store.error?.() ?? null };
}

/** Marks a section that still shows sample data in live mode. */
export function SampleNote() {
  const { mode } = useAppInfo();
  if (mode === "demo") return null;
  return <div className="tiny full" style={{ border: "1px dashed var(--line2)", borderRadius: "var(--r-sm)", padding: "8px 10px" }}>Sample data. This section connects to your real data in a later update.</div>;
}

/** Why check-ins, measurements and photos couldn't load, if they couldn't. Always null in the demo. */
export function useProgressError(): string | null {
  const store = useStore() as Partial<LiveStore> & ReturnType<typeof useStore>;
  return useSyncExternalStore(store.subscribe, () => store.progressError?.() ?? null);
}

/** Client, live: a quiet line while the app runs from the copy on the phone, and what's waiting to send. */
export function OfflineBanner() {
  const store = useStore() as Partial<LiveStore> & ReturnType<typeof useStore>;
  const snap = useSyncExternalStore(store.subscribe, () => `${store.offline?.() ? 1 : 0}|${outboxLabel(store.pending?.() ?? [])}`);
  const [off, waiting] = [snap.startsWith("1"), snap.slice(2)];
  if (!off && !waiting) return null;
  return (
    <div className="offline-pill full" role="status">
      <span className="dot" aria-hidden />
      {off ? `No signal. You can still train: ${waiting ? waiting.replace("waiting to send", "will send") : "your session saves on this phone"} when you're back online.` : `Back online. Sending ${waiting.replace(" waiting to send", "")}…`}
    </div>
  );
}
