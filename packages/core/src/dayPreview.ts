import type { SessionSets } from "./session";
import { isWarmup } from "./workout";
import type { Exercise, Workout, WorkoutItem } from "./types";

/* What a training day holds, for the preview before it starts and the overview inside the player. Pure: the caller passes the exercise lookup. */

export interface PreviewRow {
  key: string;
  group: string;
  exercise: Exercise;
  /** "4 × 5 · 70 kg", "3 × 40s" or "4 × 8-10 · up to 80 kg". */
  line: string;
  /** True when this row shares its block letter (A1, A2) with another row: a superset or circuit. */
  linked: boolean;
  /** Part of the coach's warm-up, run before set 1. */
  warmup: boolean;
}

export interface DayPreview {
  rows: PreviewRow[];
  exercises: number;
  sets: number;
  minutes: number;
  /** Kit needed, in the order it first appears, bodyweight left out. */
  equipment: string[];
}

const groupLetter = (g: string) => g.replace(/\d+$/, "");

export function prescriptionLine(item: Pick<WorkoutItem, "sets" | "reps" | "kg" | "setPlan">, unit = "kg", fmt: (kg: number) => string | number = (k) => k): string {
  const reps = item.setPlan?.length ? item.setPlan.map((s) => s.reps).join("/") : item.reps;
  const top = item.setPlan?.length ? Math.max(...item.setPlan.map((s) => s.kg)) : item.kg;
  const load = top > 0 ? ` · ${item.setPlan?.length ? "up to " : ""}${fmt(top)} ${unit}` : "";
  return `${item.sets} × ${reps}${load}`;
}

export function dayPreview(workout: Pick<Workout, "items" | "minutes">, exerciseFor: (item: WorkoutItem) => Exercise, unit = "kg", fmt?: (kg: number) => string | number): DayPreview {
  const letters = new Map<string, number>();
  for (const it of workout.items) letters.set(groupLetter(it.group), (letters.get(groupLetter(it.group)) ?? 0) + 1);
  const rows = workout.items.map((it) => ({
    key: it.key,
    group: it.group,
    exercise: exerciseFor(it),
    line: prescriptionLine(it, unit, fmt),
    linked: !isWarmup(it) && (letters.get(groupLetter(it.group)) ?? 0) > 1,
    warmup: isWarmup(it),
  }));
  const equipment: string[] = [];
  for (const r of rows) {
    const e = r.exercise.equipment?.trim();
    if (e && !/^(none|bodyweight|body weight)$/i.test(e) && !equipment.some((x) => x.toLowerCase() === e.toLowerCase())) equipment.push(e);
  }
  return {
    rows,
    exercises: new Set(workout.items.map((i) => i.exerciseId)).size,
    sets: workout.items.filter((i) => !isWarmup(i)).reduce((n, i) => n + i.sets, 0),
    minutes: workout.minutes,
    equipment,
  };
}

/** Sets done per exercise in a live session, for the in-workout overview. */
export function exerciseProgress(items: Pick<WorkoutItem, "key" | "sets">[], sets: SessionSets): { key: string; done: number; of: number; complete: boolean }[] {
  return items.map((it) => {
    const done = (sets[it.key] ?? []).filter((s) => s.done).length;
    return { key: it.key, done, of: it.sets, complete: done >= it.sets };
  });
}
