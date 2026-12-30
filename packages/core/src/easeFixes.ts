/* Small ease-of-use helpers for the client app (30 Dec 2026). Pure and tested. */

/** "67.5 kg × 5 @ RPE 7" → "67.5×5"; "35 s" → "35 s"; "8 reps" → "8"; nothing for a first time or a new exercise. */
export function previousShort(lastTime: string): string | null {
  const t = lastTime.trim();
  if (!t || /^(first time|new exercise)$/i.test(t)) return null;
  const kg = t.match(/^([\d.,]+)\s*(kg|lb)\s*[×x]\s*(\d+)/i);
  if (kg) return `${kg[1]}×${kg[3]}`;
  const secs = t.match(/^(\d+)\s*s\b/i);
  if (secs) return `${secs[1]} s`;
  const reps = t.match(/^(\d+)\s*reps?\b/i);
  if (reps) return reps[1] ?? null;
  return null;
}

/* Swipe tips: "Got it" hides a tip, but if the person still never swipes it comes back after a week, at most twice. */
export interface TipState { dismissedAt: number; times: number }
export const TIP_RETURN_DAYS = 7;
export const TIP_MAX_RETURNS = 2;

export function readTip(raw: string | null): TipState | null {
  if (!raw) return null;
  if (raw === "1") return { dismissedAt: 0, times: TIP_MAX_RETURNS + 1 }; // tips dismissed before this change stay hidden
  try { const v = JSON.parse(raw) as TipState; return typeof v.dismissedAt === "number" ? v : null; } catch { return null; }
}

export function tipShouldShow(raw: string | null, swipedEver: boolean, now: number): boolean {
  const s = readTip(raw);
  if (!s) return true;
  if (swipedEver || s.times > TIP_MAX_RETURNS) return false;
  return now - s.dismissedAt >= TIP_RETURN_DAYS * 86_400_000;
}

export function tipDismissed(raw: string | null, now: number): string {
  const s = readTip(raw);
  return JSON.stringify({ dismissedAt: now, times: (s?.times ?? 0) + 1 });
}

/** Everyday words people type for each More page, beyond its title. */
export const MENU_WORDS: Record<string, string> = {
  food: "food meals eat calories macros diet nutrition",
  habits: "water drink steps sleep bedtime habits",
  goals: "goals badges target",
  book: "book session call appointment",
  classes: "class group",
  programmes: "programme program plan",
  resources: "guides videos library",
  assess: "test assessment",
  form: "form video check",
  team: "team high five friends",
  challenges: "challenge race",
  apps: "strava watch garmin apple health connect",
  account: "privacy delete data download account",
  settings: "units kg lb language settings",
};

/** Search the More page: every word must appear in the key, title, line under it or its everyday words. */
export function filterMenu<T extends readonly [string, string, string]>(items: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter(([k, title, sub]) => { const hay = `${k} ${title} ${sub} ${MENU_WORDS[k] ?? ""}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
}
