/* Domain types shared by the coach and client apps.
   They mirror the Supabase schema in supabase/migrations: a workout item is a
   prescription, a logged set is what the client actually did. */
import type { ExerciseComment } from "./exerciseComments";

import type { Readiness } from "./readiness";

export type MovementPattern = "Squat" | "Hinge" | "Push" | "Pull" | "Isolation" | "Core" | "Carry" | "Power" | "Mobility";
export type BodyArea = "Legs" | "Chest" | "Back" | "Shoulders" | "Arms" | "Core" | "Full body";
/** The section of the APEX Movement Library sheet a movement comes from. */
export type TrainingType = "Strength" | "Accessory" | "Power" | "Plyometric" | "Isometric" | "Balance" | "Core" | "Mobility" | "Stretching" | "Yoga";

export interface Exercise {
  id: number;
  name: string;
  aliases: string[];
  pattern: MovementPattern;
  category: BodyArea;
  equipment: string;
  muscles: string[];
  /** Step-by-step instructions. Code only for now: not yet a database column. */
  steps?: string[];
  /** Coaching tips. */
  cues: string[];
  /** Empty until a coach writes one. */
  commonMistake: string;
  type: TrainingType;
  /** "Primary Focus" from the sheet, e.g. "Lateral Core (Obliques)". */
  focus: string;
  /** Short HELIX demo clip. Code only for now: not yet a database column. */
  video?: DemoVideo;
  /** Where it comes from. Missing = the shared APEX library. */
  source?: ExerciseSource;
  /** A trainer's own exercise: the trainer who owns it. */
  ownerId?: string;
  /** A YouTube demo, played in YouTube's own embedded player (never downloaded). */
  youtubeId?: string;
  /** The trainer's short description of the exercise. */
  description?: string;
  difficulty?: Difficulty;
  /** Easier or harder versions the trainer suggests. */
  variations?: string[];
  /** Hidden from the library but kept for workouts and history that use it. */
  archived?: boolean;
  /** The trainer's own clip (source "upload"). `video` carries a playable link to it once signed. */
  upload?: UploadedVideo;
  /** Shared with the trainer's gym: every trainer there can use it. */
  shared?: boolean;
  /** Another trainer's exercise shared with the gym: that trainer's name. Missing for your own. */
  teamFrom?: string;
}

/** apex = the shared APEX library; custom = written by the trainer; youtube = a trainer's YouTube link; upload = the trainer's own clip. */
export type ExerciseSource = "apex" | "custom" | "youtube" | "upload";
export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export interface DemoVideo {
  src: string;
  /** Which HELIX avatar performs it (APEX clips only). */
  avatar?: "male" | "female";
  /** A still shown while the clip loads (a trainer's upload has its own). */
  poster?: string;
}

/** A trainer's own uploaded clip, kept in their private storage folder. */
export interface UploadedVideo {
  path: string;
  posterPath: string | null;
  seconds: number;
  bytes: number;
}

export type Risk = "high" | "medium" | "low";
export type TrainingMode = "Online" | "Hybrid" | "In person";

export interface Client {
  id: number;
  name: string;
  initials: string;
  plan: string;
  goal: string;
  mode: TrainingMode;
  adherence: number;
  streak: number;
  lastSeen: string;
  monthlyRevenue: number;
  weightKg: number;
  bodyFatPct: number;
  risk: Risk;
}

/** One prescribed exercise in a workout. `group` is "A" for a straight set, "B1"/"B2" for a superset. */
export interface WorkoutItem {
  key: string;
  group: string;
  exerciseId: number;
  sets: number;
  /** Reps as written by the coach: "5", "8-10" or a hold such as "40s". */
  reps: string;
  kg: number;
  rpe: number;
  restSeconds: number;
  /** Summary of the client's previous performance, shown on every set. */
  lastTime: string;
  /** Different reps and kg per set (a pyramid, top set + back-offs). One entry per set; absent = every set the same. */
  setPlan?: SetTarget[];
  /** "circuit": the block runs round by round with timed stations. Absent = a straight set, superset, tri-set or giant set. */
  blockStyle?: BlockStyle;
  /** The coach's note for this exercise, shown to the client: "each side", "tempo 3-1-1", "pause at the bottom". */
  note?: string;
}

export interface SetTarget {
  reps: string;
  kg: number;
}

export type BlockStyle = "circuit";

export interface Workout {
  name: string;
  week: number;
  ofWeeks: number;
  minutes: number;
  items: WorkoutItem[];
}

/** One training day of a program. Its key is the database id of the workout. */
export interface ProgramDay extends Workout {
  key: string;
  /** 0 = Monday … 6 = Sunday. */
  dayIndex: number;
}

/** A client's program: weeks × training days. */
export interface Program {
  name: string;
  weeks: number;
  days: ProgramDay[];
}

/** A program saved for reuse. Items carry no keys or history: each client gets a fresh copy. */
export interface ProgramTemplate {
  id: string;
  name: string;
  /** One line for the library, e.g. "3 days a week, full body". */
  note?: string;
  weeks: number;
  days: TemplateDay[];
  /** Built into APEX, so it can't be deleted. */
  starter?: boolean;
}

export interface TemplateDay {
  week: number;
  dayIndex: number;
  name: string;
  minutes: number;
  items: Omit<WorkoutItem, "key" | "lastTime">[];
}

export interface SessionLog {
  workoutName: string;
  sets: number;
  volumeKg: number;
  minutes: number;
  rpe: number;
  prs: number;
  /** The client's note to the coach. */
  note?: string;
  /** What the client saw at the end and the coach receives. Missing on older sessions. */
  summary?: WorkoutSummary;
}

/** The client's training so far, used for personal bests and the "vs last time" comparison. */
export interface TrainingHistory {
  /** Heaviest completed set per exercise id. */
  bestKg: Record<number, number>;
  previous: PreviousSession | null;
  /** Best estimated 1RM per session for each exercise id, oldest first, for plateau alerts. Missing on older saved state. */
  trend?: Record<number, number[]>;
  /** Readiness scores from recent sessions, oldest first. Missing on older saved state. */
  readiness?: ReadinessPoint[];
  /** Finished sessions, newest first, for the weekly story and share cards. Missing on older saved state. */
  sessions?: RecentSession[];
}

/** One finished session, as the weekly story needs it. */
export interface RecentSession {
  /** ISO date-time the session finished. */
  at: string;
  workoutName: string;
  sets: number;
  volumeKg: number;
  minutes: number;
  bests: PersonalBest[];
  /** How hard it felt, 1–10, for the weekly load. Missing on older saved state. */
  rpe?: number;
}

export interface ReadinessPoint {
  /** ISO date-time the session started. */
  at: string;
  score: number;
}

export interface PreviousSession {
  workoutName: string;
  sets: number;
  volumeKg: number;
  minutes: number;
}

export interface MuscleWork {
  muscle: string;
  sets: number;
}

export interface PersonalBest {
  exerciseId: number;
  exercise: string;
  kg: number;
  previousKg: number;
}

/** What the client did on one exercise: completed sets added up. */
export interface ExerciseTotal {
  exerciseId: number;
  exercise: string;
  sets: number;
  /** Total reps over completed sets. 0 for holds. */
  reps: number;
  /** Total seconds for holds such as a plank. 0 otherwise. */
  seconds: number;
  /** Total metres for distance stations such as a run or a sled push. Missing on older summaries. */
  metres?: number;
  /** Heaviest completed set, 0 for bodyweight. */
  topKg: number;
  /** kg × reps over completed sets: the total weight lifted on this exercise. */
  volumeKg?: number;
}

export interface WorkoutSummary {
  /** Per exercise, in workout order. Missing on summaries saved before it was added. */
  exercises?: ExerciseTotal[];
  /** Reps over the whole workout, holds excluded. */
  totalReps?: number;
  /** kg × reps over the whole workout. */
  totalKg?: number;
  muscles: MuscleWork[];
  bests: PersonalBest[];
  /** Change against the previous session. Null on the first session. */
  vsLast: { volumeKg: number; sets: number; minutes: number } | null;
  /** A light-hearted way to picture the volume, e.g. "about 2 grand pianos". */
  fun: string;
  /** The pre-session check, when the client did it. */
  readiness?: Readiness;
  /** What the client said about single exercises during the session. */
  comments?: ExerciseComment[];
  /** Logged in one tap: every set done exactly as the coach wrote it. */
  asPlanned?: boolean;
}

export interface Message {
  from: "coach" | "client";
  text: string;
  time: string;
  /** A voice note: where the recording is stored (or a local link in the demo) and how long it runs. */
  voice?: { path: string; seconds: number };
}

export interface Food {
  id: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Weight of one portion in grams (or ml for drinks), so the amount can be changed by weight. */
  grams?: number;
  /** Shelf in the food list, e.g. "Protein", "Carbs", "Fruit". */
  group?: string;
  /** Per portion, when known (scanned packs). */
  fibre?: number;
  sugar?: number;
  salt?: number;
  /** Nutri-Score a-e and NOVA group 1-4 from Open Food Facts, when the pack has them. */
  grade?: "a" | "b" | "c" | "d" | "e";
  nova?: 1 | 2 | 3 | 4;
}

/** A set as the client fills it in during a session. */
export interface SetEntry {
  kg: string;
  reps: string;
  done: boolean;
}
