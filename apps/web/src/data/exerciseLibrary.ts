import {
  EXERCISES, EXERCISE_COLUMNS, EXERCISE_COLUMNS_V1, VIDEO_COLUMNS, clipPaths, videoTypeOf, type UploadedVideo, copyName, draftFrom, exerciseDraftProblem, draftToExercise, exerciseById, fromExerciseRow, isKnownExercise, ownExercises, registerExercises, toExerciseRow,
  unregisterExercise, nextFolderPosition, type ExerciseFolder, youtubeId, youtubeOembedUrl, parseOembed, type Exercise, type ExerciseDraft, type ExerciseRow, type YoutubeInfo,
} from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";

/** The trainer's own exercise library. Every change also updates the shared registry, so the Builder and every
    screen that looks an exercise up by id sees it straight away. */
export interface ExerciseLibraryApi {
  /** Loads the trainer's own exercises (archived too, so old workouts still show them) and saved ids.
      `videos` is false until the video storage step has been run. */
  load(): Promise<{ saved: Set<number>; videos: boolean; folders: ExerciseFolder[] | null; filed: Map<number, string>; /** The trainer's gym, if any: colleagues' shared exercises are loaded too. */ gym: string | null }>;
  create(d: ExerciseDraft): Promise<Exercise>;
  update(id: number, d: ExerciseDraft): Promise<Exercise>;
  duplicate(e: Exercise): Promise<Exercise>;
  setArchived(id: number, archived: boolean): Promise<void>;
  /** Deletes it; if a workout or log still uses it, archives it instead and says so. */
  remove(id: number): Promise<"deleted" | "archived">;
  setSaved(id: number, saved: boolean): Promise<void>;
  /** Stores a clip and its cover frame in the trainer's private folder. Save the exercise with it afterwards. */
  uploadVideo(file: File, poster: Blob | null, seconds: number): Promise<UploadedVideo & { src: string; posterSrc: string | null }>;
  /** Removes a clip that was uploaded but not kept (the trainer cancelled or chose another). */
  discardVideo(v: UploadedVideo): Promise<void>;
  /** Folders (stage 3). `folders` from load() is null until the folders SQL step has been run. */
  createFolder(name: string, after: readonly ExerciseFolder[]): Promise<ExerciseFolder>;
  renameFolder(id: string, name: string): Promise<void>;
  /** Deletes the folder; its exercises stay in the library. */
  deleteFolder(id: string): Promise<void>;
  /** Moves exercises into a folder, or out of any folder (null). */
  file(ids: readonly number[], folderId: string | null): Promise<void>;
}

export const LIBRARY_NEEDS_UPDATE = "needs-update";
const isMissing = (e: { code?: string; message?: string } | null) =>
  e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "42703" || e?.code === "PGRST204";
const isMissingColumn = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "PGRST204";
const fail = (e: { code?: string; message: string }) => (isMissing(e) ? new Error(LIBRARY_NEEDS_UPDATE) : new Error(e.message));

export const VIDEO_BUCKET = "exercise-videos";
/** Signed links last a day; the app signs again on every load. */
const LINK_SECONDS = 24 * 3600;

/** Adds playable links to trainers' uploaded clips (private storage, so each link is signed). */
async function withVideoLinks(db: SupabaseClient, list: Exercise[]): Promise<Exercise[]> {
  const paths = [...new Set(list.flatMap((e) => (e.upload ? [e.upload.path, ...(e.upload.posterPath ? [e.upload.posterPath] : [])] : [])))];
  if (!paths.length) return list;
  const { data } = await db.storage.from(VIDEO_BUCKET).createSignedUrls(paths, LINK_SECONDS);
  const url = new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
  return list.map((e) => {
    const src = e.upload && url.get(e.upload.path);
    if (!src) return e;
    const poster = e.upload?.posterPath ? url.get(e.upload.posterPath) : undefined;
    return { ...e, video: { src, ...(poster ? { poster } : {}) } };
  });
}

const stripVideo = (row: ReturnType<typeof toExerciseRow>) => {
  const copy: Record<string, unknown> = { ...row };
  for (const k of VIDEO_COLUMNS) delete copy[k];
  return copy;
};

export function liveExerciseLibrary(db: SupabaseClient, coachId: string): ExerciseLibraryApi {
  // Until the stage 2 SQL is run there are no video columns: read and write without them.
  let videos = true;
  const cols = () => (videos ? EXERCISE_COLUMNS : EXERCISE_COLUMNS_V1);
  const write = async (row: ReturnType<typeof toExerciseRow>, id?: number) => {
    const body = videos ? row : stripVideo(row);
    const q = id === undefined
      ? db.from("exercises").insert(body).select(cols()).single<ExerciseRow>()
      : db.from("exercises").update({ ...body, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_coach_id", coachId).select(cols()).single<ExerciseRow>();
    const { data, error } = await q;
    if (error) throw fail(error);
    const [ex] = await withVideoLinks(db, [fromExerciseRow(data)]);
    registerExercises([ex!]);
    return ex!;
  };
  const checked = (d: ExerciseDraft) => {
    const problem = exerciseDraftProblem(d);
    if (problem) throw new Error(problem);
    return toExerciseRow(d, coachId);
  };
  /** Deletes a clip's files unless another of the trainer's exercises still uses them (a duplicate). */
  const dropFiles = async (v: UploadedVideo | undefined, exceptId?: number) => {
    if (!v) return;
    if (ownExercises().some((e) => e.id !== exceptId && e.upload?.path === v.path)) return;
    await db.storage.from(VIDEO_BUCKET).remove([v.path, ...(v.posterPath ? [v.posterPath] : [])]);
  };
  /** Exercises gym colleagues shared (the database only returns those of the trainer's own gym). */
  async function loadTeam(): Promise<string | null> {
    const { data: g } = await db.rpc("my_gym").maybeSingle<{ id: string; name: string }>();
    if (!g) return null;
    const [rows, team] = await Promise.all([
      db.from("exercises").select(cols()).eq("visibility", "team").neq("owner_coach_id", coachId).is("archived_at", null).returns<ExerciseRow[]>(),
      db.rpc("gym_team"),
    ]);
    if (rows.error) return g.name;
    const names = new Map(((team.data ?? []) as { coach_id: string; full_name: string }[]).map((m) => [m.coach_id, m.full_name]));
    const list = (rows.data ?? []).map((r) => ({ ...fromExerciseRow(r), teamFrom: names.get(r.owner_coach_id ?? "") ?? "A colleague" }));
    registerExercises(await withVideoLinks(db, list));
    return g.name;
  }
  async function setArchived(id: number, archived: boolean) {
    const { error } = await db.from("exercises").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).eq("owner_coach_id", coachId);
    if (error) throw fail(error);
    const { archived: _was, ...rest } = exerciseById(id);
    registerExercises([archived ? { ...rest, archived: true } : rest]);
  }
  return {
    async load() {
      let res = await db.from("exercises").select(cols()).eq("owner_coach_id", coachId).returns<ExerciseRow[]>();
      if (res.error && isMissingColumn(res.error) && videos) {
        videos = false;
        res = await db.from("exercises").select(cols()).eq("owner_coach_id", coachId).returns<ExerciseRow[]>();
      }
      if (res.error) throw fail(res.error);
      registerExercises(await withVideoLinks(db, (res.data ?? []).map(fromExerciseRow)));
      const gym = await loadTeam();
      const { data: saved, error: sErr } = await db.from("coach_saved_exercises").select("exercise_id").eq("coach_id", coachId).returns<{ exercise_id: number }[]>();
      if (sErr) throw fail(sErr);
      const [fo, fi] = await Promise.all([
        db.from("coach_exercise_folders").select("id, name, position").eq("coach_id", coachId).returns<ExerciseFolder[]>(),
        db.from("coach_exercise_filed").select("exercise_id, folder_id").eq("coach_id", coachId).returns<{ exercise_id: number; folder_id: string }[]>(),
      ]);
      // Until the folders step is run, the folder buttons stay hidden.
      const folders = fo.error || fi.error ? null : fo.data ?? [];
      const filed = new Map((fi.data ?? []).map((r) => [Number(r.exercise_id), r.folder_id]));
      return { saved: new Set((saved ?? []).map((r) => Number(r.exercise_id))), videos, folders, filed, gym };
    },
    create: (d) => write(checked(d)),
    async update(id, d) {
      const before = exerciseById(id).upload;
      const ex = await write(checked(d), id);
      if (before && before.path !== d.upload?.path) await dropFiles(before, id).catch(() => {});
      return ex;
    },
    duplicate: (e) => write(checked({ ...draftFrom(e), name: copyName(e.name) })),
    setArchived,
    async remove(id) {
      const upload = exerciseById(id).upload;
      const { error } = await db.from("exercises").delete().eq("id", id).eq("owner_coach_id", coachId);
      if (error?.code === "23503") {
        await setArchived(id, true);
        return "archived";
      }
      if (error) throw fail(error);
      unregisterExercise(id);
      await dropFiles(upload, id).catch(() => {});
      return "deleted";
    },
    async setSaved(id, saved) {
      const { error } = saved
        ? await db.from("coach_saved_exercises").upsert({ coach_id: coachId, exercise_id: id })
        : await db.from("coach_saved_exercises").delete().eq("coach_id", coachId).eq("exercise_id", id);
      if (error) throw fail(error);
    },
    async uploadVideo(file, poster, seconds) {
      const type = videoTypeOf(file);
      const where = clipPaths(coachId, crypto.randomUUID(), type);
      const up = await db.storage.from(VIDEO_BUCKET).upload(where.video, file, { contentType: type, upsert: false });
      if (up.error) throw new Error(/bucket not found/i.test(up.error.message) ? "Video uploads aren't switched on yet: run the video storage SQL step." : `Couldn't upload the video: ${up.error.message}`);
      let posterPath: string | null = null;
      if (poster) {
        const pu = await db.storage.from(VIDEO_BUCKET).upload(where.poster, poster, { contentType: "image/jpeg", upsert: false });
        if (!pu.error) posterPath = where.poster;
      }
      const v: UploadedVideo = { path: where.video, posterPath, seconds, bytes: file.size };
      const [linked] = await withVideoLinks(db, [{ ...EXERCISES[0]!, upload: v }]);
      return { ...v, src: linked?.video?.src ?? "", posterSrc: linked?.video?.poster ?? null };
    },
    async discardVideo(v) {
      await dropFiles(v);
    },
    async createFolder(name, after) {
      const { data, error } = await db.from("coach_exercise_folders").insert({ coach_id: coachId, name: name.trim(), position: nextFolderPosition(after) })
        .select("id, name, position").single<ExerciseFolder>();
      if (error) throw new Error(error.code === "23505" ? "You already have a folder with that name." : fail(error).message);
      return data;
    },
    async renameFolder(id, name) {
      const { error } = await db.from("coach_exercise_folders").update({ name: name.trim() }).eq("id", id).eq("coach_id", coachId);
      if (error) throw new Error(error.code === "23505" ? "You already have a folder with that name." : fail(error).message);
    },
    async deleteFolder(id) {
      const { error } = await db.from("coach_exercise_folders").delete().eq("id", id).eq("coach_id", coachId);
      if (error) throw fail(error);
    },
    async file(ids, folderId) {
      if (!ids.length) return;
      const { error } = folderId
        ? await db.from("coach_exercise_filed").upsert(ids.map((exercise_id) => ({ coach_id: coachId, exercise_id, folder_id: folderId })))
        : await db.from("coach_exercise_filed").delete().eq("coach_id", coachId).in("exercise_id", [...ids]);
      if (error) throw fail(error);
    },
  };
}

/* ───────────── demo: kept in this browser ───────────── */

const OWN = "apex-own-exercises-v1";
const SAVED = "apex-saved-exercises-v1";
const FOLDERS = "apex-exercise-folders-v1";
const FILED = "apex-exercise-filed-v1";
/* Demo folders so the page shows how filing works. */
const SAMPLE_FOLDERS: ExerciseFolder[] = [{ id: "demo-warm", name: "Warm-ups", position: 1 }, { id: "demo-core", name: "Core", position: 2 }];
const SAMPLE_FILED: [number, string][] = [[100002, "demo-warm"], [100001, "demo-core"]];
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
    variations: ["Hold a wall for balance", "Add a pause at the open position"], youtubeUrl: "", upload: null, shared: true,
  }, 100002),
  draftToExercise({
    name: "Copenhagen Plank", category: "Core", pattern: "Core", type: "Isometric", equipment: "Box", muscles: ["Adductors", "Obliques"],
    difficulty: "Advanced", description: "Side plank with the top leg on a bench.", steps: [], cues: ["Long line from head to heel"], commonMistake: "Hips dropping.",
    variations: ["Short lever: knee on the bench"], youtubeUrl: "", upload: null, shared: false,
  }, 100001),
];

/* Two exercises gym colleagues shared, so the demo's Gym library tab shows how sharing works. */
const TEAM_SAMPLES: Exercise[] = [
  { ...draftToExercise({
    name: "Sled Push Intervals", category: "Full body", pattern: "Carry", type: "Power", equipment: "Sled", muscles: ["Quads", "Glutes", "Calves"],
    difficulty: "Intermediate", description: "Hyrox-style sled push: 4 x 15 m, walk back to rest.", steps: ["Arms long, hands high on the poles", "Drive with short, fast steps", "Walk back, then go again"],
    cues: ["Lean at 45 degrees", "Push the floor away"], commonMistake: "Standing too upright and losing drive.", variations: ["Heavier, 10 m", "Lighter, 25 m for speed"], youtubeUrl: "", upload: null, shared: true,
  }, 100101, "t-amara"), teamFrom: "Amara Okafor" },
  { ...draftToExercise({
    name: "Tempo Split Squat 3-1-1", category: "Legs", pattern: "Squat", type: "Accessory", equipment: "Dumbbell", muscles: ["Quads", "Glutes"],
    difficulty: "Beginner", description: "Three seconds down, one second pause, one second up. Great after a knee niggle.", steps: [], cues: ["Front shin can travel forward", "Stay tall"],
    commonMistake: "Bouncing out of the bottom.", variations: ["Bodyweight only", "Back foot raised"], youtubeUrl: "", upload: null, shared: true,
  }, 100102, "t-luis"), teamFrom: "Luis Moreno" },
];

/** Demo: makes the trainer's own exercises (kept in this browser) known before any workout using them is shown,
    in the client app too. */
export const registerDemoExercises = (): void => registerExercises([...withDemoLinks(read<Exercise[] | null>(OWN, null) ?? SAMPLES), ...TEAM_SAMPLES]);

/* Demo uploads play from this browser's memory for this visit only (a video is too big to keep in local storage). */
const demoClips = new Map<string, string>();
const withDemoLinks = (list: Exercise[]): Exercise[] =>
  list.map((e) => {
    const src = e.upload && demoClips.get(e.upload.path);
    if (!src) { const { video: _v, ...rest } = e; return e.upload ? rest : e; }
    const poster = e.upload?.posterPath ? demoClips.get(e.upload.posterPath) : undefined;
    return { ...e, video: { src, ...(poster ? { poster } : {}) } };
  });

export function demoExerciseLibrary(): ExerciseLibraryApi {
  const all = () => read<Exercise[] | null>(OWN, null) ?? SAMPLES;
  const store = (list: Exercise[]) => { keep(OWN, list.map(({ video: _v, ...e }) => (e.upload ? e : { ...e, ...(_v ? { video: _v } : {}) }))); registerExercises(withDemoLinks(list)); };
  const nextId = () => Math.max(100000, ...all().map((e) => e.id)) + 1;
  const put = (ex: Exercise) => { store([ex, ...all().filter((e) => e.id !== ex.id)]); return ex; };
  return {
    async load() {
      registerExercises([...withDemoLinks(all()), ...TEAM_SAMPLES]);
      return { gym: "HELIX Performance", saved: new Set(read<number[]>(SAVED, [1, 4, 9])), videos: true, folders: read(FOLDERS, SAMPLE_FOLDERS), filed: new Map(read(FILED, SAMPLE_FILED)) };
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
    async uploadVideo(file, poster, seconds) {
      const where = clipPaths("demo", crypto.randomUUID(), videoTypeOf(file));
      const src = URL.createObjectURL(file);
      demoClips.set(where.video, src);
      const posterSrc = poster ? URL.createObjectURL(poster) : null;
      if (posterSrc) demoClips.set(where.poster, posterSrc);
      return { path: where.video, posterPath: posterSrc ? where.poster : null, seconds, bytes: file.size, src, posterSrc };
    },
    async discardVideo(v) {
      for (const p of [v.path, v.posterPath]) if (p && demoClips.has(p)) { URL.revokeObjectURL(demoClips.get(p)!); demoClips.delete(p); }
    },
    async createFolder(name, after) {
      const f = { id: `demo-${crypto.randomUUID()}`, name: name.trim(), position: nextFolderPosition(after) };
      keep(FOLDERS, [...read(FOLDERS, SAMPLE_FOLDERS), f]);
      return f;
    },
    async renameFolder(id, name) {
      keep(FOLDERS, read(FOLDERS, SAMPLE_FOLDERS).map((f) => (f.id === id ? { ...f, name: name.trim() } : f)));
    },
    async deleteFolder(id) {
      keep(FOLDERS, read(FOLDERS, SAMPLE_FOLDERS).filter((f) => f.id !== id));
      keep(FILED, read(FILED, SAMPLE_FILED).filter(([, f]) => f !== id));
    },
    async file(ids, folderId) {
      const m = new Map(read(FILED, SAMPLE_FILED));
      for (const id of ids) { if (folderId) m.set(id, folderId); else m.delete(id); }
      keep(FILED, [...m]);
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
  // Newest columns first; older databases (before the library or video steps) lack some, so step back.
  const BASIC = "id, owner_coach_id, name, aliases, pattern, body_area, equipment, muscles, cues, common_mistake, training_type, focus";
  for (const cols of [EXERCISE_COLUMNS, EXERCISE_COLUMNS_V1, BASIC]) {
    const { data, error } = await db.from("exercises").select(cols).in("id", missing).returns<ExerciseRow[]>();
    if (error && isMissingColumn(error)) continue;
    if (data?.length) registerExercises(await withVideoLinks(db, data.map((r) => fromExerciseRow({ ...({ source: null, description: null, steps: null, difficulty: null, variations: null, youtube_id: null, archived_at: null } as Partial<ExerciseRow>), ...r } as ExerciseRow))));
    return;
  }
}

export { ownExercises };
