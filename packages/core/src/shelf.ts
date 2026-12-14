/* Session shelf: single extra sessions the coach puts on a shelf (a hotel-room session, 20 minutes of core,
   a recovery flow) that clients may pick on a day with nothing planned. The coach writes every session and
   chooses what is on the shelf; clients can't change them, and the coach can hide the shelf from any client
   with the "Extra sessions" switch. A shelf session is logged like any other and the coach sees it. */

import { heroForWorkout, type HeroImage } from "./hero";
import type { Workout } from "./types";

export interface ShelfSession {
  id: string;
  title: string;
  /** One line for the client: "No kit, 25 minutes, for travel days". */
  note: string;
  workout: Workout;
  /** ISO time it was put on the shelf. */
  addedAt: string;
}

export const SHELF_MAX = 24;
export const SHELF_TITLE_MAX = 60;
export const SHELF_NOTE_MAX = 140;

export const SHELF_IDEAS = ["Travel day, no kit", "20-minute core", "Recovery and mobility", "Extra conditioning", "Hotel gym"];

export function shelfProblem(s: Pick<ShelfSession, "title" | "note" | "workout">): string | null {
  if (!s.title.trim()) return "Give the session a name";
  if (s.title.length > SHELF_TITLE_MAX) return `Keep the name under ${SHELF_TITLE_MAX} characters`;
  if (s.note.length > SHELF_NOTE_MAX) return `Keep the note under ${SHELF_NOTE_MAX} characters`;
  if (!s.workout.items.length) return "This day has no exercises yet";
  return null;
}

/** A shelf copy of a programme day: its own item keys, no "last time" text from the source client. */
export function shelfFromDay(day: Workout, id: string, title = day.name, note = "", now = new Date().toISOString()): ShelfSession {
  const workout: Workout = {
    name: title.trim() || day.name,
    week: 1,
    ofWeeks: 1,
    minutes: day.minutes,
    items: day.items.map((it, i) => ({ ...it, key: `${id}-${i}`, lastTime: "" })),
  };
  return { id, title: title.trim() || day.name, note: note.trim(), workout, addedAt: now };
}

export const shelfCover = (s: ShelfSession): HeroImage => heroForWorkout({ items: s.workout.items, name: s.title });

/** "25 min · 6 exercises". */
export function shelfMeta(s: ShelfSession): string {
  const n = s.workout.items.length;
  return `${s.workout.minutes ? `${s.workout.minutes} min · ` : ""}${n} exercise${n === 1 ? "" : "s"}`;
}

export function cleanShelf(list: unknown): ShelfSession[] {
  if (!Array.isArray(list)) return [];
  const out: ShelfSession[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Partial<ShelfSession>;
    const w = r.workout;
    if (!w || typeof w !== "object" || !Array.isArray(w.items) || !w.items.length) continue;
    const title = String(r.title ?? "").trim().slice(0, SHELF_TITLE_MAX);
    if (!title || out.length >= SHELF_MAX) continue;
    out.push({ id: String(r.id ?? `shelf-${out.length + 1}`).slice(0, 64), title, note: String(r.note ?? "").slice(0, SHELF_NOTE_MAX), workout: { ...w, name: title }, addedAt: typeof r.addedAt === "string" ? r.addedAt : new Date(0).toISOString() });
  }
  return out;
}

/* ---------- Database rows ---------- */

export interface CoachShelfRow { coach_id: string; sessions: { items: ShelfSession[] }; updated_at?: string }
export const toShelfRow = (items: ShelfSession[], coachId: string): CoachShelfRow => ({ coach_id: coachId, sessions: { items: cleanShelf(items) }, updated_at: new Date().toISOString() });
export const fromShelfRow = (r: CoachShelfRow | null): ShelfSession[] => cleanShelf(r?.sessions?.items);
