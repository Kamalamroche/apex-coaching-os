/**
 * Streak shields: a missed day doesn't wipe a long run.
 * Every 7 days of streak earns a shield (hold at most 2). A missed day inside a run spends one
 * and the streak carries on. Worked out from history alone, so nothing new is stored.
 */
export const SHIELD_EVERY = 7;
export const SHIELD_MAX = 2;

export interface ShieldStreak {
  /** Days in the current run (saved days don't add to it). */
  days: number;
  /** Shields in hand now. */
  shields: number;
  /** Days a shield saved in the current run, newest last. Indexes into `closed`. */
  saved: number[];
  /** Today isn't closed yet and the run would end without it. */
  atRisk: boolean;
}

/**
 * `closed` is one entry per day, oldest first, ending with today.
 * Today being open never breaks the run: the day isn't over.
 */
export function shieldStreak(closed: boolean[]): ShieldStreak {
  let run = 0, shields = 0, saved: number[] = [];
  const last = closed.length - 1;
  closed.forEach((c, i) => {
    if (c) {
      run++;
      if (run % SHIELD_EVERY === 0) shields = Math.min(SHIELD_MAX, shields + 1);
    } else if (i === last) {
      // today: still time
    } else if (run > 0 && shields > 0) {
      shields--;
      saved = [...saved, i];
    } else {
      run = 0; shields = 0; saved = [];
    }
  });
  const todayClosed = !!closed[last];
  return { days: run, shields, saved, atRisk: !todayClosed && run > 0 && shields === 0 };
}

export interface SessionDay { dayIndex: number; week: number; name: string; minutes: number }

/**
 * The coach's next session after today. `todayIndex` is 0 for Monday.
 * Looks later this week first, then the next programme week (or week 1 again when the block ends).
 */
export function nextSession(days: SessionDay[], todayIndex: number, week: number): (SessionDay & { inDays: number }) | null {
  if (!days.length) return null;
  const weeks = [...new Set(days.map((d) => d.week))].sort((a, b) => a - b);
  const later = days.filter((d) => d.week === week && d.dayIndex > todayIndex).sort((a, b) => a.dayIndex - b.dayIndex)[0];
  if (later) return { ...later, inDays: later.dayIndex - todayIndex };
  const nextWeek = weeks.find((w) => w > week) ?? weeks[0]!;
  const first = days.filter((d) => d.week === nextWeek).sort((a, b) => a.dayIndex - b.dayIndex)[0];
  return first ? { ...first, inDays: 7 - todayIndex + first.dayIndex } : null;
}

/** "Tomorrow", "Thursday", "Next Monday". */
export function whenLabelFor(inDays: number, dayIndex: number): string {
  const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  if (inDays === 1) return "Tomorrow";
  return inDays < 7 ? names[dayIndex]! : `Next ${names[dayIndex]}`;
}
