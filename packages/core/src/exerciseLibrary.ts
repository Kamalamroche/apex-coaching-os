/* The trainer's exercise library: their own exercises (written, YouTube or uploaded), saved APEX movements,
   and the filters the Builder and the library screen share. Mirrors public.exercises and
   public.coach_saved_exercises in supabase/migrations/20261215090000_exercise_library.sql. */
import { EXERCISES } from "./data/exercises";
import type { BodyArea, Difficulty, Exercise, ExerciseSource, MovementPattern, TrainingType, UploadedVideo } from "./types";
import { youtubeId } from "./youtube";

export const BODY_AREAS: BodyArea[] = ["Legs", "Chest", "Back", "Shoulders", "Arms", "Core", "Full body"];
export const PATTERNS: MovementPattern[] = ["Squat", "Hinge", "Push", "Pull", "Isolation", "Core", "Carry", "Power", "Mobility"];
export const TRAINING_TYPES: TrainingType[] = ["Strength", "Accessory", "Power", "Plyometric", "Isometric", "Balance", "Core", "Mobility", "Stretching", "Yoga"];
export const DIFFICULTIES: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];

/** The equipment most movements use, most common first, for the filter and the create form. */
export const EQUIPMENT: string[] = (() => {
  const count = new Map<string, number>();
  for (const e of EXERCISES) count.set(e.equipment, (count.get(e.equipment) ?? 0) + 1);
  return [...count.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).map(([k]) => k);
})();

export const sourceOf = (e: Exercise): ExerciseSource => e.source ?? "apex";
export const hasDemo = (e: Exercise): boolean => !!(e.video || e.youtubeId);

/* Gym shorthand trainers type: "db rdl", "kb swing", "sl" for single leg. */
const SHORTCUTS: Record<string, string> = {
  db: "dumbbell", kb: "kettlebell", bb: "barbell", ez: "ez bar", bw: "bodyweight", mb: "medicine ball",
  sl: "single leg", sa: "single arm", ohp: "overhead press", rdl: "romanian deadlift", trx: "suspension trainer",
};

/** The words of a search, with shorthand expanded ("db" → "dumbbell"). */
export const searchWords = (query: string): string[] =>
  query.toLowerCase().split(/\s+/).filter(Boolean).map((w) => SHORTCUTS[w] ?? w);

const haystack = (e: Exercise) =>
  [e.name, ...e.aliases, e.pattern, e.type, e.equipment, e.category, e.focus, ...e.muscles].join(" ").toLowerCase();

export type SourceFilter = "All" | "APEX" | "Mine" | "Gym";

export interface ExerciseFilter {
  query?: string;
  area?: BodyArea | "All";
  pattern?: MovementPattern | "All";
  type?: TrainingType | "All";
  equipment?: string | "All";
  source?: SourceFilter;
  /** Only exercises with a demo video (APEX clip, upload or YouTube). */
  withVideo?: boolean;
  /** Only the trainer's saved (favourite) exercises. */
  savedOnly?: boolean;
  /** The trainer's saved exercise ids. */
  saved?: ReadonlySet<number>;
}

/** How many filters (beyond search) are on, for the "Filters · 2" button. */
export const activeFilterCount = (f: ExerciseFilter): number =>
  [f.area, f.pattern, f.type, f.equipment, f.source].filter((v) => v && v !== "All").length + Number(!!f.withVideo) + Number(!!f.savedOnly);

/** Every filter at once, so "dumbbell + hinge + has video" works in one go. Archived exercises never show. */
export function filterExercises(list: Exercise[], f: ExerciseFilter): Exercise[] {
  const words = searchWords(f.query ?? "");
  return list.filter((e) => {
    if (e.archived) return false;
    if (f.area && f.area !== "All" && e.category !== f.area) return false;
    if (f.pattern && f.pattern !== "All" && e.pattern !== f.pattern) return false;
    if (f.type && f.type !== "All" && e.type !== f.type) return false;
    if (f.equipment && f.equipment !== "All" && e.equipment !== f.equipment) return false;
    if (f.source === "APEX" && sourceOf(e) !== "apex") return false;
    if (f.source === "Mine" && (sourceOf(e) === "apex" ? !f.saved?.has(e.id) : !!e.teamFrom)) return false;
    if (f.source === "Gym" && !e.teamFrom && !(e.shared && e.ownerId)) return false;
    if (f.withVideo && !hasDemo(e)) return false;
    if (f.savedOnly && !f.saved?.has(e.id)) return false;
    if (words.length) {
      const h = haystack(e);
      if (!words.every((w) => h.includes(w))) return false;
    }
    return true;
  });
}

/* ───────────── a trainer's own exercise ───────────── */

/** What the create / edit form holds. */
export interface ExerciseDraft {
  name: string;
  category: BodyArea;
  pattern: MovementPattern;
  type: TrainingType;
  equipment: string;
  muscles: string[];
  difficulty: Difficulty | null;
  description: string;
  steps: string[];
  cues: string[];
  commonMistake: string;
  variations: string[];
  /** A YouTube link, or empty. */
  youtubeUrl: string;
  /** The trainer's own uploaded clip, if any. It wins over a YouTube link. */
  upload: UploadedVideo | null;
  /** Shared with the trainer's gym. */
  shared: boolean;
}

export const emptyDraft = (name = ""): ExerciseDraft => ({
  name, category: "Full body", pattern: "Isolation", type: "Strength", equipment: "Bodyweight", muscles: [], difficulty: null,
  description: "", steps: [], cues: [], commonMistake: "", variations: [], youtubeUrl: "", upload: null, shared: false,
});

/** The form for an existing exercise: edit your own, or start a private copy of an APEX or gym colleague's one. */
export const draftFrom = (e: Exercise): ExerciseDraft => ({
  name: e.name, category: e.category, pattern: e.pattern, type: e.type, equipment: e.equipment, muscles: [...e.muscles],
  difficulty: e.difficulty ?? null, description: e.description ?? "", steps: [...(e.steps ?? [])], cues: [...e.cues],
  commonMistake: e.commonMistake, variations: [...(e.variations ?? [])], youtubeUrl: e.youtubeId ? `https://youtu.be/${e.youtubeId}` : "",
  // A gym colleague's clip stays in their storage: your own copy starts without it, and private.
  upload: e.teamFrom ? null : e.upload ?? null, shared: !e.teamFrom && !!e.shared,
});

export const NAME_MAX = 80;
export const TEXT_MAX = 600;
export const LIST_MAX = 12;

/** Why the draft can't be saved, or null. */
export function exerciseDraftProblem(d: ExerciseDraft): string | null {
  const name = d.name.trim();
  if (name.length < 2) return "Give the exercise a name.";
  if (name.length > NAME_MAX) return `Keep the name to ${NAME_MAX} characters.`;
  if (d.description.length > TEXT_MAX || d.commonMistake.length > TEXT_MAX) return `Keep each text to ${TEXT_MAX} characters.`;
  if ([d.steps, d.cues, d.variations, d.muscles].some((l) => l.length > LIST_MAX)) return `Keep each list to ${LIST_MAX} lines.`;
  if (d.youtubeUrl.trim() && !youtubeId(d.youtubeUrl)) return "That doesn't look like a YouTube link. Copy it from Share on YouTube.";
  return null;
}

/** One line per entry, blank lines dropped. */
export const lines = (text: string): string[] => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, LIST_MAX);

/* ───────────── database rows ───────────── */

export interface ExerciseRow {
  id: number;
  owner_coach_id: string | null;
  name: string;
  aliases: string[] | null;
  pattern: string;
  body_area: string;
  equipment: string;
  muscles: string[] | null;
  cues: string[] | null;
  common_mistake: string | null;
  training_type: string | null;
  focus: string | null;
  source: string | null;
  description: string | null;
  steps: string[] | null;
  difficulty: string | null;
  variations: string[] | null;
  youtube_id: string | null;
  archived_at: string | null;
  video_path?: string | null;
  poster_path?: string | null;
  video_seconds?: number | null;
  video_bytes?: number | null;
  visibility?: string | null;
}

/** The columns a trainer's exercise is read with (stage 1: written and YouTube exercises). */
export const EXERCISE_COLUMNS_V1 = "id, owner_coach_id, name, aliases, pattern, body_area, equipment, muscles, cues, common_mistake, training_type, focus, source, visibility, description, steps, difficulty, variations, youtube_id, archived_at";
/** With uploaded videos (stage 2). */
export const EXERCISE_COLUMNS = `${EXERCISE_COLUMNS_V1}, video_path, poster_path, video_seconds, video_bytes`;
/** The video columns, left out when writing to a database without stage 2. */
export const VIDEO_COLUMNS = ["video_path", "poster_path", "video_seconds", "video_bytes"] as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pick = <T extends string>(all: readonly T[], v: string | null | undefined, fallback: T): T =>
  all.find((x) => x.toLowerCase() === (v ?? "").toLowerCase()) ?? fallback;

export function fromExerciseRow(r: ExerciseRow): Exercise {
  const src = (["custom", "youtube", "upload"] as const).find((s) => s === r.source) ?? "custom";
  return {
    id: Number(r.id),
    name: r.name,
    aliases: r.aliases ?? [],
    pattern: pick(PATTERNS, cap(r.pattern), "Isolation"),
    category: pick(BODY_AREAS, r.body_area, "Full body"),
    equipment: r.equipment,
    muscles: r.muscles ?? [],
    cues: r.cues ?? [],
    commonMistake: r.common_mistake ?? "",
    type: pick(TRAINING_TYPES, r.training_type, "Strength"),
    focus: r.focus ?? "",
    source: src,
    ...(r.owner_coach_id ? { ownerId: r.owner_coach_id } : {}),
    ...(r.steps?.length ? { steps: r.steps } : {}),
    ...(r.description ? { description: r.description } : {}),
    ...(r.difficulty ? { difficulty: pick(DIFFICULTIES, r.difficulty, "Intermediate") } : {}),
    ...(r.variations?.length ? { variations: r.variations } : {}),
    ...(r.youtube_id ? { youtubeId: r.youtube_id } : {}),
    ...(r.archived_at ? { archived: true } : {}),
    ...(r.visibility === "team" ? { shared: true } : {}),
    ...(r.video_path ? { upload: { path: r.video_path, posterPath: r.poster_path ?? null, seconds: Number(r.video_seconds ?? 0), bytes: Number(r.video_bytes ?? 0) } } : {}),
  };
}

/** The row to insert or update for a draft. The database gives a new exercise its id. */
export function toExerciseRow(d: ExerciseDraft, coachId: string): Omit<ExerciseRow, "id" | "archived_at" | "aliases" | "focus"> {
  const yt = youtubeId(d.youtubeUrl);
  return {
    owner_coach_id: coachId,
    name: d.name.trim(),
    pattern: d.pattern.toLowerCase(),
    body_area: d.category,
    equipment: d.equipment.trim() || "Bodyweight",
    muscles: d.muscles.map((m) => m.trim()).filter(Boolean),
    cues: d.cues,
    common_mistake: d.commonMistake.trim() || null,
    training_type: d.type,
    source: d.upload ? "upload" : yt ? "youtube" : "custom",
    description: d.description.trim() || null,
    steps: d.steps,
    difficulty: d.difficulty,
    variations: d.variations,
    youtube_id: yt,
    video_path: d.upload?.path ?? null,
    poster_path: d.upload?.posterPath ?? null,
    video_seconds: d.upload ? Math.round(d.upload.seconds) : null,
    video_bytes: d.upload?.bytes ?? null,
    visibility: d.shared ? "team" : "private",
  };
}

/** A draft as an exercise, for the demo (stored in this browser) and for the preview. */
export const draftToExercise = (d: ExerciseDraft, id: number, ownerId?: string): Exercise =>
  fromExerciseRow({ ...toExerciseRow(d, ownerId ?? ""), id, aliases: [], focus: null, archived_at: null, owner_coach_id: ownerId ?? null });

/** "Copy" in a duplicated name, without stacking "Copy Copy". */
export const copyName = (name: string): string => (/\(copy\)$/i.test(name) ? name : `${name} (copy)`.slice(0, NAME_MAX));
