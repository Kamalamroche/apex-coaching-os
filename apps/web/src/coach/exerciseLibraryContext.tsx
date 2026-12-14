import { onExercisesChanged } from "@apex/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAppInfo } from "../app/AppContext";
import { LIBRARY_NEEDS_UPDATE, demoExerciseLibrary, liveExerciseLibrary, type ExerciseLibraryApi } from "../data/exerciseLibrary";
import type { CoachLiveProps } from "./CoachApp";

interface LibraryState {
  api: ExerciseLibraryApi;
  /** APEX movements the trainer saved (hearted). */
  saved: ReadonlySet<number>;
  toggleSaved: (id: number) => Promise<void>;
  /** False until the stage 1 SQL has been run on the live database: the new buttons stay hidden. */
  ready: boolean;
  /** False until the video storage step has been run: the upload tab explains what's needed. */
  videos: boolean;
}

const Ctx = createContext<LibraryState | null>(null);

let version = 0;
const subscribe = (fn: () => void) => onExercisesChanged(() => { version++; fn(); });

/** Re-renders when a trainer exercise is created, edited, archived or deleted. */
export const useExercisesVersion = () => useSyncExternalStore(subscribe, () => version);

/** Loads the trainer's own exercises once for the whole coach app. */
export function ExerciseLibraryProvider({ live, children }: { live?: CoachLiveProps; children: ReactNode }) {
  const { mode } = useAppInfo();
  const api = useMemo(() => (mode === "live" && live ? liveExerciseLibrary(live.db, live.coachId) : demoExerciseLibrary()), [mode, live]);
  const [saved, setSaved] = useState<ReadonlySet<number>>(new Set());
  const [ready, setReady] = useState(false);
  const [videos, setVideos] = useState(false);
  useEffect(() => {
    let on = true;
    api.load().then((r) => { if (on) { setSaved(r.saved); setVideos(r.videos); setReady(true); } }, (e: Error) => { if (on) setReady(e.message !== LIBRARY_NEEDS_UPDATE); });
    return () => { on = false; };
  }, [api]);
  const toggleSaved = useCallback(async (id: number) => {
    const on = !saved.has(id);
    setSaved((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    try {
      await api.setSaved(id, on);
    } catch (e) {
      setSaved((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
      throw e;
    }
  }, [api, saved]);
  const value = useMemo(() => ({ api, saved, toggleSaved, ready, videos }), [api, saved, toggleSaved, ready, videos]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The library for screens inside the coach app. Outside the provider (e.g. tests), a demo library. */
export function useExerciseLibrary(): LibraryState {
  const v = useContext(Ctx);
  const fallback = useMemo<LibraryState>(() => ({ api: demoExerciseLibrary(), saved: new Set(), toggleSaved: async () => {}, ready: false, videos: false }), []);
  return v ?? fallback;
}
