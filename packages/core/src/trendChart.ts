/* Progress charts (weight, measurements, lifts, custom measures): the maths behind one interactive chart.
   Pure: the chart in packages/ui draws what these return. */

export type Better = "up" | "down";

/** Time windows a person can pick above a dated chart. */
export const TREND_RANGES = [
  { id: "1m", label: "1M", days: 31 },
  { id: "3m", label: "3M", days: 92 },
  { id: "6m", label: "6M", days: 183 },
  { id: "1y", label: "1Y", days: 366 },
  { id: "all", label: "All", days: Infinity },
] as const;
export type TrendRange = (typeof TREND_RANGES)[number]["id"];

/** Round step for gridlines: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return nice * pow;
}

/**
 * Gridline values that cover min..max with round numbers, about `count` gaps between them.
 * A flat line still gets a band around it, so it sits in the middle and not on the floor.
 */
export function niceTicks(min: number, max: number, count = 3): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  let lo = min;
  let hi = max;
  if (hi - lo < 1e-9) {
    const pad = Math.abs(lo) > 0 ? Math.abs(lo) * 0.05 : 1;
    lo -= pad;
    hi += pad;
  }
  const step = niceStep(hi - lo, count);
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 1e6; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

export interface TrendStats {
  first: number;
  last: number;
  change: number;
  low: number;
  high: number;
  avg: number;
  /** Index of the best value: the highest, or the lowest when lower is better. The first one when tied. */
  bestIndex: number;
  /** True when the change goes the right way; null when the chart has no "better" direction or nothing changed. */
  good: boolean | null;
}

export function trendStats(values: readonly number[], better?: Better): TrendStats | null {
  if (!values.length) return null;
  const first = values[0]!;
  const last = values.at(-1)!;
  let low = first;
  let high = first;
  let sum = 0;
  let bestIndex = 0;
  values.forEach((v, i) => {
    low = Math.min(low, v);
    high = Math.max(high, v);
    sum += v;
    const best = values[bestIndex]!;
    if (better === "down" ? v < best : v > best) bestIndex = i;
  });
  const change = round(last - first);
  return {
    first, last, change, low, high,
    avg: round(sum / values.length),
    bestIndex,
    good: !better || change === 0 ? null : better === "up" ? change > 0 : change < 0,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** The first index inside the window that ends at the newest date. Keeps at least two points so a line can be drawn. */
export function rangeStart(dates: readonly string[], range: TrendRange): number {
  const days = TREND_RANGES.find((r) => r.id === range)?.days ?? Infinity;
  if (!dates.length || !Number.isFinite(days)) return 0;
  const end = Date.parse(dates.at(-1)!);
  const from = end - days * 86_400_000;
  const i = dates.findIndex((d) => Date.parse(d) >= from);
  return Math.max(0, Math.min(i < 0 ? 0 : i, dates.length - 2));
}

/** The ranges worth offering: those that would show fewer points than All, plus All. */
export function usefulRanges(dates: readonly string[]): TrendRange[] {
  if (dates.length < 4) return [];
  const out: TrendRange[] = [];
  let last = 0;
  for (const r of TREND_RANGES) {
    if (r.id === "all") break;
    const start = rangeStart(dates, r.id);
    // Only a range that drops points, and drops a different number than the shorter one before it.
    if (start > 0 && start !== last) out.push(r.id);
    last = start;
  }
  return out.length ? [...out, "all"] : [];
}

/** "3 Nov" (this year) or "3 Nov 25". */
export function chartDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "2-digit" }) });
}

/** The point nearest to a pointer at `x` across a chart `width` wide with `n` evenly spaced points. */
export function nearestIndex(x: number, width: number, n: number): number {
  if (n <= 1 || width <= 0) return 0;
  return Math.max(0, Math.min(n - 1, Math.round((x / width) * (n - 1))));
}

/** A number for a label: up to `decimals` places, no trailing zeros. */
export function chartNumber(n: number, decimals = 1): string {
  return String(Number(n.toFixed(decimals)));
}
