/* Supplements: the coach writes each client's plan (what, how much, when). The client ticks them off each day.
   Clients can't add their own: the coach keeps control, the client tells them in chat if they take something else. */

export type SupplementTime = "morning" | "breakfast" | "pre" | "post" | "evening" | "bed";

export interface Supplement {
  id: string;
  name: string;
  /** Free text so any unit fits: "5 g", "2000 IU", "1 capsule", "1 scoop". */
  dose: string;
  when: SupplementTime;
  /** Training days only (pre-workout, intra-workout carbs). */
  trainingOnly?: boolean;
  /** A short note from the coach: "with food", "mix with 300 ml water". */
  note?: string;
}

export interface SupplementTick { supplementId: string; day: string }

export const SUPPLEMENTS_MAX = 12;

/** When to take it, in the order of a day, grouped into three parts the client can tick through. */
export const SUPPLEMENT_TIMES: { key: SupplementTime; label: string; part: "Morning" | "Training" | "Evening" }[] = [
  { key: "morning", label: "On waking", part: "Morning" },
  { key: "breakfast", label: "With breakfast", part: "Morning" },
  { key: "pre", label: "Before training", part: "Training" },
  { key: "post", label: "After training", part: "Training" },
  { key: "evening", label: "With dinner", part: "Evening" },
  { key: "bed", label: "Before bed", part: "Evening" },
];
export const supplementTimeLabel = (t: SupplementTime): string => SUPPLEMENT_TIMES.find((x) => x.key === t)?.label ?? t;
export const isSupplementTime = (v: unknown): v is SupplementTime => SUPPLEMENT_TIMES.some((t) => t.key === v);

/** Common starting points the coach can pick from. Doses are typical labels, and the coach can change any of them. */
export const SUPPLEMENT_STARTERS: Omit<Supplement, "id">[] = [
  { name: "Creatine monohydrate", dose: "5 g", when: "breakfast" },
  { name: "Whey protein", dose: "1 scoop (30 g)", when: "post", note: "Mix with water or milk" },
  { name: "Vitamin D3", dose: "1000 IU", when: "breakfast", note: "With food" },
  { name: "Omega-3 fish oil", dose: "1 g", when: "evening", note: "With food" },
  { name: "Magnesium", dose: "300 mg", when: "bed" },
  { name: "Multivitamin", dose: "1 tablet", when: "breakfast" },
  { name: "Electrolytes", dose: "1 sachet", when: "pre", trainingOnly: true, note: "In 500 ml water" },
  { name: "Caffeine", dose: "100 mg", when: "pre", trainingOnly: true },
  { name: "Iron", dose: "14 mg", when: "breakfast" },
  { name: "Vitamin B12", dose: "1 tablet", when: "breakfast" },
  { name: "Casein protein", dose: "1 scoop (30 g)", when: "bed" },
  { name: "Collagen", dose: "10 g", when: "morning" },
];

/** Which picture to show for a supplement. The coach writes the name freely, so match on words, with a general picture for anything else. */
const SUPPLEMENT_PICS: [RegExp, string][] = [
  [/creatine/i, "creatine"],
  [/casein/i, "casein"],
  [/whey|protein/i, "whey"],
  [/vit(amin)?\.?\s*d|\bd3\b/i, "vitamin-d"],
  [/omega|fish oil|krill|\bepa\b|\bdha\b/i, "omega-3"],
  [/magnes/i, "magnesium"],
  [/multi/i, "multivitamin"],
  [/electrolyte|salt|hydration|sodium/i, "electrolytes"],
  [/caffeine|pre.?workout/i, "caffeine"],
  [/\biron\b|ferr/i, "iron"],
  [/b.?12|b complex/i, "b12"],
  [/collagen/i, "collagen"],
];
export const supplementPhoto = (name: string): string => `/supplements/${SUPPLEMENT_PICS.find(([re]) => re.test(name))?.[1] ?? "generic"}.webp`;

/** What's wrong with a supplement the coach is writing, or null. */
export function supplementProblem(s: Pick<Supplement, "name" | "dose">): string | null {
  if (!s.name.trim()) return "Give it a name.";
  if (s.name.trim().length > 60) return "Keep the name under 60 characters.";
  if (!s.dose.trim()) return "Add the dose, e.g. 5 g or 1 capsule.";
  if (s.dose.trim().length > 30) return "Keep the dose under 30 characters.";
  return null;
}

/** Tidy and cap a plan read from the database or storage. */
export function cleanSupplements(raw: unknown): Supplement[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .filter((x) => typeof x.id === "string" && typeof x.name === "string" && typeof x.dose === "string")
    .map((x) => ({
      id: String(x.id),
      name: String(x.name).slice(0, 60),
      dose: String(x.dose).slice(0, 30),
      when: isSupplementTime(x.when) ? x.when : "breakfast",
      ...(x.trainingOnly === true ? { trainingOnly: true } : {}),
      ...(typeof x.note === "string" && x.note.trim() ? { note: x.note.trim().slice(0, 80) } : {}),
    }))
    .slice(0, SUPPLEMENTS_MAX);
}

/** The supplements due on a day, in the order of the day. Training-only ones show on training days (or when we don't know). */
export function supplementsDue(plan: Supplement[], training: boolean | null): Supplement[] {
  const order = (t: SupplementTime) => SUPPLEMENT_TIMES.findIndex((x) => x.key === t);
  return plan.filter((s) => !s.trainingOnly || training !== false).sort((a, b) => order(a.when) - order(b.when));
}

/** Due supplements grouped into Morning, Training and Evening, leaving out empty parts. */
export function supplementParts(due: Supplement[]): { part: string; items: Supplement[] }[] {
  const parts = ["Morning", "Training", "Evening"] as const;
  return parts
    .map((part) => ({ part, items: due.filter((s) => SUPPLEMENT_TIMES.find((t) => t.key === s.when)?.part === part) }))
    .filter((p) => p.items.length > 0);
}

export const isTaken = (ticks: SupplementTick[], id: string, day: string): boolean => ticks.some((t) => t.supplementId === id && t.day === day);

export function toggleSupplementTick(ticks: SupplementTick[], id: string, day: string, taken: boolean): SupplementTick[] {
  const rest = ticks.filter((t) => !(t.supplementId === id && t.day === day));
  return taken ? [...rest, { supplementId: id, day }] : rest;
}

/** How many of a day's supplements were taken. */
export function takenOn(due: Supplement[], ticks: SupplementTick[], day: string): { taken: number; due: number } {
  return { taken: due.filter((s) => isTaken(ticks, s.id, day)).length, due: due.length };
}

/**
 * For the coach: the share of supplements ticked across some days (days with nothing due don't count).
 * `trainingOn` says whether a day was a training day (null when unknown).
 */
export function supplementAdherence(plan: Supplement[], ticks: SupplementTick[], days: string[], trainingOn: (day: string) => boolean | null = () => null): { pct: number | null; taken: number; due: number; perfectDays: number } {
  let taken = 0;
  let due = 0;
  let perfectDays = 0;
  for (const d of days) {
    const list = supplementsDue(plan, trainingOn(d));
    if (!list.length) continue;
    const t = takenOn(list, ticks, d);
    taken += t.taken;
    due += t.due;
    if (t.taken === t.due) perfectDays += 1;
  }
  return { pct: due ? Math.round((taken / due) * 100) : null, taken, due, perfectDays };
}

/* ---------- Database rows ---------- */

export interface SupplementPlanRow { client_id: string; plan: { items: Supplement[] }; updated_at?: string }
export interface SupplementTickRow { client_id: string; supplement_id: string; day: string }
export const toSupplementPlanRow = (items: Supplement[], clientId: string): SupplementPlanRow => ({ client_id: clientId, plan: { items: cleanSupplements(items) }, updated_at: new Date().toISOString() });
export const fromSupplementPlanRow = (r: SupplementPlanRow | null): Supplement[] => cleanSupplements(r?.plan?.items);
export const fromSupplementTickRow = (r: SupplementTickRow): SupplementTick => ({ supplementId: r.supplement_id, day: r.day });

/** A sample plan for the demo client. */
export const sampleSupplements = (): Supplement[] => [
  { id: "demo-sup-creatine", name: "Creatine monohydrate", dose: "5 g", when: "breakfast" },
  { id: "demo-sup-d3", name: "Vitamin D3", dose: "1000 IU", when: "breakfast", note: "With food" },
  { id: "demo-sup-whey", name: "Whey protein", dose: "1 scoop (30 g)", when: "post", trainingOnly: true, note: "Mix with water or milk" },
  { id: "demo-sup-mag", name: "Magnesium", dose: "300 mg", when: "bed" },
];
