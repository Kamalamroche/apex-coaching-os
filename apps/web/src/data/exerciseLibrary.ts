import {
  EXERCISE_COLUMNS, copyName, draftFrom, exerciseDraftProblem, draftToExercise, exerciseById, fromExerciseRow, isKnownExercise, ownExercises, registerExercises, toExerciseRow,
  unregisterExercise, youtubeId, youtubeOembedUrl, parseOembed, type Exercise, type ExerciseDraft, type ExerciseRow, type YoutubeInfo,
} from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";

/** The trainer's own exercise library. Every change also updates the shared registry, so the Builder and every
    screen that looks an exercise up by id sees it straight away. */
export interface ExerciseLibraryApi {
  /** Loads the trainer's own exercises (archived too, so old workouts still show them) and saved ids. */
  load(): Promise<{ saved: Set<number> }>;
  create(d: ExerciseDraft): Promise<Exercise>;
  update(id: number, d: ExerciseDraft): Promise<Exercise>;
  duplicate(e: Exercise): Promise<Exercise>;
  setArchived(id: number, archived: boolean): Promise<void>;
  /** Deletes it; if a workout or log still uses it, archives it instead and says so. */
  remove(id: number): Promise<"deleted" | "archived">;
  setSaved(id: number, saved: boolean): Promise<void>;
}

export const LIBRARY_NEEDS_UPDATE = "needs-update";
const isMissing = (e: { code?: string; message?: string } | null) =>
  e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "42703" || e?.code === "PGRST204";
const fail = (e: { code?: string; message: string }) => (isMissing(e) ? new Error(LIBRARY_NEEDS_UPDATE) : new Error(e.message));

export function liveExerciseLibrary(db: SupabaseClient, coachId: string): ExerciseLibraryApi {
  const write = async (row: ReturnType<typeof toExerciseRow>, id?: number) => {
    const q = id === undefined
      ? db.from("exercises").insert(row).select(EXERCISE_COLUMNS).single<ExerciseRow>()
      : db.from("exercises").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_coach_id", coachId).select(EXERCISE_COLUMNS).single<ExerciseRow>();
    const { data, error } = await q;
    if (error) throw fail(error);
    const ex = fromExerciseRow(data);
    registerExercises([ex]);
    return ex;
  };
  const checked = (d: ExerciseDraft) => {
    const problem = exerciseDraftProblem(d);
    if (problem) throw new Error(problem);
    return toExerciseRow(d, coachId);
  };
  async function setArchived(id: number, archived: boolean) {
    const { error } = await db.from("exercises").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).eq("owner_coach_id", coachId);
    if (error) throw fail(error);
    const { archived: _was, ...rest } = exerciseById(id);
    registerExercises([archived ? { ...rest, archived: true } : rest]);
  }
  return {
    async load() {
      const [{ data, error }, { data: saved, error: sErr }] = await Promise.all([
        db.from("exercises").select(EXERCISE_COLUMNS).eq("owner_coach_id", coachId).returns<ExerciseRow[]>(),
        db.from("coach_saved_exercises").select("exercise_id").eq("coach_id", coachId).returns<{ exercise_id: number }[]>(),
      ]);
      if (error) throw fail(error);
      registerExercises((data ?? []).map(fromExerciseRow));
      if (sErr) throw fail(sErr);
      return { saved: new Set((saved ?? []).map((r) => Number(r.exercise_id))) };
    },
    create: (d) => write(checked(d)),
    update: (id, d) => write(checked(d), id),
    duplicate: (e) => write(checked({ ...draftFrom(e), name: copyName(e.name) })),
    setArchived,
    async remove(id) {
      const { error } = await db.from("exercises").delete().eq("id", id).eq("owner_coach_id", coachId);
      if (error?.code === "23503") {
        await setArchived(id, true);
        return "archived";
      }
      if (error) throw fail(error);
      unregisterExercise(id);
      return "deleted";
    },
    async setSaved(id, saved) {
      const { error } = saved
        ? await db.from("coach_saved_exercises").upsert({ coach_id: coachId, exercise_id: id })
        : await db.from("coach_saved_exercises").delete().eq("coach_id", coachId).eq("exercise_id", id);
      if (error) throw fail(error);
    },
  };
}

/* ───────────── demo: kept in this browser ───────────── */

const OWN = "apex-own-exercises-v1";
const SAVED = "apex-saved-exercises-v1";
const read = <T,>(key: string, fallback: T): T => {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
};
const keep = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* this visit only */ } };

/* Two examples so the demo shows what a trainer's own library looks like: one written, one from YouTube. */
const SAMPLES: Exercise[] = [
  draftToExercise({
    name: "Banded Hip Airplane", category: "Legs", pattern: "Mobility", type: "Balance", equipment: "Resistance band", muscles: ["Glutes", "Adductors", "Core"],
    difficulty: "Intermediate", description: "Hip control on one leg. Great before single-leg work.",
    steps: ["Stand on one leg, soft knee, band round the hips", "Hinge until your chest is level", "Open the hips to the side, then close them back under control"],
    cues: ["Keep the standing knee over the middle of the foot", "Move from the hip, not the lower back"], commonMistake: "Rushing the turn and losing balance.",
    variations: ["Hold a wall for balance", "Add a pause at the open position"], youtubeUrl: "",
  }, 100002),
  draftToExercise({
    name: "Copenhagen Plank", category: "Core", pattern: "Core", type: "Isometric", equipment: "Box", muscles: ["Adductors", "Obliques"],
    difficulty: "Advanced", description: "Side plank with the top leg on a bench.", steps: [], cues: ["Long line from head to heel"], commonMistake: "Hips dropping.",
    variations: ["Short lever: knee on the bench"], youtubeUrl: "",
  }, 100001),
];

/** Demo: makes the trainer's own exercises (kept in this browser) known before any workout using them is shown,
    in the client app too. */
export const registerDemoExercises = (): void => registerExercises(read<Exercise[] | null>(OWN, null) ?? SAMPLES);

export function demoExerciseLibrary(): ExerciseLibraryApi {
  const all = () => read<Exercise[] | null>(OWN, null) ?? SAMPLES;
  const store = (list: Exercise[]) => { keep(OWN, list); registerExercises(list); };
  const nextId = () => Math.max(100000, ...all().map((e) => e.id)) + 1;
  const put = (ex: Exercise) => { store([ex, ...all().filter((e) => e.id !== ex.id)]); return ex; };
  return {
    async load() {
      registerExercises(all());
      return { saved: new Set(read<number[]>(SAVED, [1, 4, 9])) };
    },
    async create(d) {
      const p = exerciseDraftProblem(d);
      if (p) throw new Error(p);
      return put(draftToExercise(d, nextId(), "demo"));
    },
    async update(id, d) {
      const p = exerciseDraftProblem(d);
      if (p) throw new Error(p);
      return put({ ...draftToExercise(d, id, "demo"), ...(exerciseById(id).archived ? { archived: true } : {}) });
    },
    async duplicate(e) {
      return put(draftToExercise({ ...draftFrom(e), name: copyName(e.name) }, nextId(), "demo"));
    },
    async setArchived(id, archived) {
      const { archived: _was, ...rest } = exerciseById(id);
      put(archived ? { ...rest, archived: true } : rest);
    },
    async remove(id) {
      keep(OWN, all().filter((e) => e.id !== id));
      unregisterExercise(id);
      return "deleted";
    },
    async setSaved(id, saved) {
      const s = new Set(read<number[]>(SAVED, [1, 4, 9]));
      if (saved) s.add(id); else s.delete(id);
      keep(SAVED, [...s]);
    },
  };
}

/** Title and channel for a YouTube link, from YouTube's public oEmbed. Null when it can't be read: the trainer types the name. */
export async function youtubeInfo(link: string): Promise<YoutubeInfo | null> {
  const id = youtubeId(link);
  if (!id) return null;
  try {
    const res = await fetch(youtubeOembedUrl(id), { signal: AbortSignal.timeout(6000) });
    return res.ok ? parseOembed(await res.json()) : null;
  } catch {
    return null;
  }
}

/** For a client app: registers any of their coach's own exercises a workout uses that aren't known yet. Never throws. */
export async function ensureExercises(db: SupabaseClient, ids: number[]): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !isKnownExercise(id));
  if (!missing.length) return;
  const { data } = await db.from("exercises").select(EXERCISE_COLUMNS).in("id", missing).returns<ExerciseRow[]>();
  if (data?.length) registerExercises(data.map(fromExerciseRow));
  // Before the stage 1 SQL is run there are no extra columns: fall back to the basic ones.
  else if (missing.length) {
    const { data: basic } = await db.from("exercises").select("id, owner_coach_id, name, aliases, pattern, body_area, equipment, muscles, cues, common_mistake, training_type, focus").in("id", missing);
    if (basic?.length) registerExercises((basic as ExerciseRow[]).map((r) => fromExerciseRow({ ...r, source: null, description: null, steps: null, difficulty: null, variations: null, youtube_id: null, archived_at: null })));
  }
}

export { ownExercises };
