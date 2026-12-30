import type { Exercise } from "../../types";

/** A how-to for a library movement: muscles ("" keeps the ones it has; a|b|c replaces them, first = primary),
    steps, coaching tips (a|b|c) and the common mistake. */
export type HowToRow = [muscles: string, steps: string[], cues: string, commonMistake: string];

export type HowTo = Partial<Pick<Exercise, "muscles" | "steps" | "cues" | "commonMistake">>;

/** Turns rows into details merged over the library. Muscles are only set when the row names them. */
export function howToDetails(rows: Record<number, HowToRow>): Record<number, HowTo> {
  return Object.fromEntries(
    Object.entries(rows).map(([id, [muscles, steps, cues, commonMistake]]) => [
      Number(id),
      { ...(muscles && { muscles: muscles.split("|") }), steps, cues: cues.split("|"), commonMistake },
    ]),
  );
}
