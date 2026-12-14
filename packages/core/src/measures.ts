/* Custom measures: beyond the seven built-in body measurements, the coach adds whatever matters for this
   client (resting heart rate, neck, a 5 km time, a grip test) and chooses whether higher or lower is better.
   The client logs a value on Progress and sees the line; the coach sees the same line. Only the coach chooses
   which measures a client has. */

export interface CustomMeasure {
  id: string;
  name: string;
  /** Free text: "bpm", "cm", "min", "kg", "reps". */
  unit: string;
  /** Which way is progress. */
  better: "up" | "down";
}

export interface MeasureEntry {
  measureId: string;
  /** "YYYY-MM-DD"; one value a day per measure. */
  day: string;
  value: number;
}

export const MEASURES_MAX = 10;
export const MEASURE_NAME_MAX = 40;
export const MEASURE_UNIT_MAX = 12;

export const MEASURE_STARTERS: Omit<CustomMeasure, "id">[] = [
  { name: "Resting heart rate", unit: "bpm", better: "down" },
  { name: "Neck", unit: "cm", better: "down" },
  { name: "Calf", unit: "cm", better: "up" },
  { name: "5 km run", unit: "min", better: "down" },
  { name: "Max push-ups", unit: "reps", better: "up" },
  { name: "Grip strength", unit: "kg", better: "up" },
  { name: "Blood pressure (top number)", unit: "mmHg", better: "down" },
  { name: "Daily steps (average)", unit: "steps", better: "up" },
];

export function measureProblem(m: Omit<CustomMeasure, "id">): string | null {
  if (!m.name.trim()) return "Give the measure a name";
  if (m.name.length > MEASURE_NAME_MAX) return `Keep the name under ${MEASURE_NAME_MAX} characters`;
  if (m.unit.length > MEASURE_UNIT_MAX) return `Keep the unit under ${MEASURE_UNIT_MAX} characters`;
  return null;
}

export function cleanMeasures(list: unknown): CustomMeasure[] {
  if (!Array.isArray(list)) return [];
  const out: CustomMeasure[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Partial<CustomMeasure>;
    const name = String(r.name ?? "").trim().slice(0, MEASURE_NAME_MAX);
    if (!name || out.length >= MEASURES_MAX) continue;
    const id = typeof r.id === "string" && r.id ? r.id.slice(0, 64) : `m-${out.length + 1}`;
    if (out.some((x) => x.id === id)) continue;
    out.push({ id, name, unit: String(r.unit ?? "").trim().slice(0, MEASURE_UNIT_MAX), better: r.better === "down" ? "down" : "up" });
  }
  return out;
}

/** A logged value must be a real, sensible number. */
export const validMeasureValue = (v: number): boolean => Number.isFinite(v) && v >= 0 && v < 1_000_000;

/** Adds or replaces the day's value for one measure. */
export function putEntry(list: MeasureEntry[], e: MeasureEntry): MeasureEntry[] {
  return [...list.filter((x) => !(x.measureId === e.measureId && x.day === e.day)), e].sort((a, b) => a.day.localeCompare(b.day));
}

/** One measure's values, oldest first. */
export const seriesOf = (entries: MeasureEntry[], measureId: string): MeasureEntry[] =>
  entries.filter((e) => e.measureId === measureId).sort((a, b) => a.day.localeCompare(b.day));

const round = (n: number) => Math.round(n * 10) / 10;

/** Latest value and the change since the first one, with whether that change is progress. */
export function measureTrend(m: CustomMeasure, entries: MeasureEntry[]): { latest: MeasureEntry; change: number | null; good: boolean | null } | null {
  const s = seriesOf(entries, m.id);
  const latest = s.at(-1);
  if (!latest) return null;
  if (s.length < 2) return { latest, change: null, good: null };
  const change = round(latest.value - s[0]!.value);
  return { latest, change, good: change === 0 ? null : (change > 0) === (m.better === "up") };
}

/** "72 bpm", "24.5 min". */
export const formatMeasure = (value: number, unit: string): string => `${round(value)}${unit ? ` ${unit}` : ""}`;

/* ---------- Database rows ---------- */

export interface ClientMeasuresRow { client_id: string; measures: { items: CustomMeasure[] }; updated_at?: string }
export interface MeasureEntryRow { client_id: string; measure_id: string; day: string; value: number | string }

export const toClientMeasuresRow = (items: CustomMeasure[], clientId: string): ClientMeasuresRow => ({ client_id: clientId, measures: { items: cleanMeasures(items) }, updated_at: new Date().toISOString() });
export const fromClientMeasuresRow = (r: ClientMeasuresRow | null): CustomMeasure[] => cleanMeasures(r?.measures?.items);
export const fromMeasureEntryRow = (r: MeasureEntryRow): MeasureEntry => ({ measureId: r.measure_id, day: r.day, value: Number(r.value) });

export const sampleMeasures = (): CustomMeasure[] => [
  { id: "demo-m-rhr", name: "Resting heart rate", unit: "bpm", better: "down" },
  { id: "demo-m-5k", name: "5 km run", unit: "min", better: "down" },
];

export function sampleMeasureEntries(today: string, addDays: (d: string, n: number) => string): MeasureEntry[] {
  const rhr = [64, 63, 63, 61, 60, 59];
  const run = [31.5, 30.8, 29.9, 29.2];
  return [
    ...rhr.map((value, i) => ({ measureId: "demo-m-rhr", day: addDays(today, -7 * (rhr.length - 1 - i)), value })),
    ...run.map((value, i) => ({ measureId: "demo-m-5k", day: addDays(today, -14 * (run.length - 1 - i)), value })),
  ];
}
