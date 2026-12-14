import { fileInto, onExercisesChanged, sortFolders, withoutFolder, type ExerciseFolder, type FolderMap } from "@apex/core";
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
  /** The trainer's gym name, when they work in one: the Gym library tab and "Share with my gym" show. */
  gym: string | null;
  /** The trainer's folders, in order. Null until the folders SQL step has been run: folder buttons stay hidden. */
  folders: ExerciseFolder[] | null;
  /** Exercise id → folder id. */
  filed: FolderMap;
  createFolder: (name: string) => Promise<ExerciseFolder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  /** Moves exercises into a folder (null = out of any folder). APEX movements filed in a folder are saved too. */
  file: (ids: readonly number[], folderId: string | null) => Promise<void>;
  /** Saves or unsaves several APEX movements at once. */
  setSavedMany: (ids: readonly number[], on: boolean) => Promise<void>;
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
  const [gym, setGym] = useState<string | null>(null);
  const [folders, setFolders] = useState<ExerciseFolder[] | null>(null);
  const [filed, setFiled] = useState<FolderMap>(new Map());
  useEffect(() => {
    let on = true;
    api.load().then((r) => { if (on) { setSaved(r.saved); setVideos(r.videos); setGym(r.gym); setFolders(r.folders && sortFolders(r.folders)); setFiled(r.filed); setReady(true); } }, (e: Error) => { if (on) setReady(e.message !== LIBRARY_NEEDS_UPDATE); });
    return () => { on = false; };
  }, [api]);
  const toggleSaved = useCallback(async (id: number) => {
    const on = !saved.has(id);
    setSaved((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    try {
      await api.setSaved(id, on);
      // Taken out of My exercises: out of its folder too.
      if (!on && filed.has(id)) { await api.file([id], null); setFiled((m) => fileInto(m, [id], null)); }
    } catch (e) {
      setSaved((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
      throw e;
    }
  }, [api, saved, filed]);
  const setSavedMany = useCallback(async (ids: readonly number[], on: boolean) => {
    const change = ids.filter((id) => saved.has(id) !== on);
    if (!change.length) return;
    setSaved((s) => { const n = new Set(s); for (const id of change) if (on) n.add(id); else n.delete(id); return n; });
    await Promise.all(change.map((id) => api.setSaved(id, on)));
    const out = on ? [] : change.filter((id) => filed.has(id));
    if (out.length) { await api.file(out, null); setFiled((m) => fileInto(m, out, null)); }
  }, [api, saved, filed]);
  const createFolder = useCallback(async (name: string) => {
    const f = await api.createFolder(name, folders ?? []);
    setFolders((list) => sortFolders([...(list ?? []), f]));
    return f;
  }, [api, folders]);
  const renameFolder = useCallback(async (id: string, name: string) => {
    await api.renameFolder(id, name);
    setFolders((list) => list && list.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)));
  }, [api]);
  const deleteFolder = useCallback(async (id: string) => {
    await api.deleteFolder(id);
    setFolders((list) => list && list.filter((f) => f.id !== id));
    setFiled((m) => withoutFolder(m, id));
  }, [api]);
  const file = useCallback(async (ids: readonly number[], folderId: string | null) => {
    const before = filed;
    setFiled((m) => fileInto(m, ids, folderId));
    try {
      if (folderId) await setSavedMany(ids.filter((id) => id < 100000), true);
      await api.file(ids, folderId);
    } catch (e) {
      setFiled(before);
      throw e;
    }
  }, [api, filed, setSavedMany]);
  const value = useMemo(() => ({ api, saved, toggleSaved, ready, videos, gym, folders, filed, createFolder, renameFolder, deleteFolder, file, setSavedMany }),
    [api, saved, toggleSaved, ready, videos, gym, folders, filed, createFolder, renameFolder, deleteFolder, file, setSavedMany]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The library for screens inside the coach app. Outside the provider (e.g. tests), a demo library. */
export function useExerciseLibrary(): LibraryState {
  const v = useContext(Ctx);
  const fallback = useMemo<LibraryState>(() => ({ api: demoExerciseLibrary(), saved: new Set(), toggleSaved: async () => {}, ready: false, videos: false, gym: null, folders: null, filed: new Map(),
    createFolder: async () => { throw new Error("No library"); }, renameFolder: async () => {}, deleteFolder: async () => {}, file: async () => {}, setSavedMany: async () => {} }), []);
  return v ?? fallback;
}
