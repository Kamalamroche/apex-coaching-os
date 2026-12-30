import { describe, expect, it } from "vitest";
import { workoutFeedback } from "./workoutFeedback";
import type { SessionLog } from "./types";

const base: SessionLog = { workoutName: "Lower A", sets: 16, volumeKg: 5200, minutes: 52, rpe: 8, prs: 0 };

describe("workoutFeedback", () => {
  it("always has a plain option", () => {
    const f = workoutFeedback(base, "Sam");
    expect(f.at(-1)!.kind).toBe("steady");
    expect(f.at(-1)!.text).toContain("5,200 kg");
  });
  it("leads with a personal best", () => {
    const f = workoutFeedback({ ...base, prs: 1, summary: { muscles: [], bests: [{ exerciseId: 1, exercise: "Back squat", kg: 100, previousKg: 95 }], vsLast: null, fun: "" } }, "Sam");
    expect(f[0]!.kind).toBe("pb");
    expect(f[0]!.text).toContain("Back squat");
    expect(f[0]!.text).toContain("up from 95 kg");
  });
  it("answers the note and a hard session, max three", () => {
    const f = workoutFeedback({ ...base, rpe: 9.5, note: "Left knee a bit sore on lunges", prs: 1, minutes: 20 }, "Sam");
    expect(f.map((x) => x.kind)).toEqual(["pb", "note", "hard"]);
    expect(f[1]!.text).toContain("Left knee");
  });
});
