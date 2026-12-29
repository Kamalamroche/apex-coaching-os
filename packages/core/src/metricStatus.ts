/* Status words for metric rows: one short word and a tone, so a number reads at a glance.
   Pure: the screens pass the numbers, the rows show the words. */

export type MetricTone = "good" | "mixed" | "behind" | "neutral";
export interface MetricStatus { tone: MetricTone; label: string }

/** Days out of a week (or any count out of a total): 70% and up is on track, under 40% is behind. */
export function countStatus(hit: number, of: number): MetricStatus {
  if (of <= 0) return { tone: "neutral", label: "No data" };
  const r = hit / of;
  if (r >= 0.7) return { tone: "good", label: "On track" };
  if (r >= 0.4) return { tone: "mixed", label: "Mixed" };
  return { tone: "behind", label: "Behind" };
}

/** A percentage where higher is better, against a good mark (default 40%, a solid enquiry win rate). */
export function rateStatus(pct: number, good = 40): MetricStatus {
  if (pct >= good) return { tone: "good", label: "Good" };
  if (pct >= good / 2) return { tone: "mixed", label: "Fair" };
  return { tone: "behind", label: "Low" };
}

/** The days of a week as marks for a strip: filled when the day counted. */
export const weekMarks = (days: { hit: boolean }[]): boolean[] => days.map((d) => d.hit);

/** Training adherence in %: 80 and up is on track, 60 to 79 mixed, under 60 behind. */
export function adherenceStatus(pct: number): MetricStatus {
  if (pct >= 80) return { tone: "good", label: "On track" };
  if (pct >= 60) return { tone: "mixed", label: "Mixed" };
  return { tone: "behind", label: "Behind" };
}

/** A change against last time: up is good, down is behind, none is the same. */
export function changeStatus(delta: number): MetricStatus {
  if (delta > 0) return { tone: "good", label: "Up" };
  if (delta < 0) return { tone: "behind", label: "Down" };
  return { tone: "neutral", label: "Same" };
}
