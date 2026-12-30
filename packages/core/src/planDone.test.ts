import { describe, expect, it } from "vitest";
import { dayStatus, doneFromSessions, weekDone, weekDoneLine } from "./planDone";
import type { Program } from "./types";
import { INITIAL_WORKOUT } from "./data/workout";

const day = (key: string, week: number, dayIndex: number) => ({ ...INITIAL_WORKOUT, key, week, dayIndex });
const P: Program = { name: "Block", weeks: 2, days: [day("a", 1, 0), day("b", 1, 2), day("c", 1, 4), day("d", 2, 0), day("e", 2, 2)] };

describe("planned against done", () => {
  const done = { a: "2026-12-21T09:00:00Z", c: "2026-12-25T10:00:00Z" };
  it("marks done, skipped and still planned", () => {
    expect(dayStatus(P, done, "a")).toBe("done");
    expect(dayStatus(P, done, "b")).toBe("missed");
    expect(dayStatus(P, done, "d")).toBe("planned");
  });
  it("sums a week", () => {
    const w = weekDone(P, done, 1);
    expect(w).toEqual({ planned: 3, done: 2, missed: 1, last: "2026-12-25T10:00:00Z" });
    expect(weekDoneLine(w)).toBe("2 of 3 done · 1 skipped");
    expect(weekDoneLine(weekDone(P, done, 2))).toBe("2 planned · nothing done yet");
  });
  it("keeps the latest finish per day", () => {
    expect(doneFromSessions([{ workout_id: "a", finished_at: "2026-12-01" }, { workout_id: "a", finished_at: "2026-12-08" }, { workout_id: null, finished_at: "2026-12-09" }])).toEqual({ a: "2026-12-08" });
  });
});
