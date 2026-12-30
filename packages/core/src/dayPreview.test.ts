import { describe, expect, it } from "vitest";
import { dayPreview, exerciseProgress, prescriptionLine } from "./dayPreview";
import { exerciseFor } from "./workout";
import type { WorkoutItem } from "./types";

const item = (o: Partial<WorkoutItem>): WorkoutItem => ({ key: "k", group: "A", exerciseId: 15, sets: 4, reps: "5", kg: 70, rpe: 8, restSeconds: 150, lastTime: "", ...o });

describe("day preview", () => {
  it("writes the prescription line", () => {
    expect(prescriptionLine(item({}))).toBe("4 × 5 · 70 kg");
    expect(prescriptionLine(item({ kg: 0, reps: "40s", sets: 3 }))).toBe("3 × 40s");
    expect(prescriptionLine(item({ sets: 3, setPlan: [{ reps: "5", kg: 80 }, { reps: "8", kg: 70 }, { reps: "8", kg: 70 }] }))).toBe("3 × 5/8/8 · up to 80 kg");
  });
  it("counts sets, links supersets and lists kit once", () => {
    const p = dayPreview({ minutes: 50, items: [item({ key: "a", group: "A" }), item({ key: "b1", group: "B1", exerciseId: 15 }), item({ key: "b2", group: "B2", exerciseId: 15, sets: 3 })] }, exerciseFor);
    expect(p.sets).toBe(11);
    expect(p.exercises).toBe(1);
    expect(p.rows.map((r) => r.linked)).toEqual([false, true, true]);
    expect(p.equipment).toEqual(["Trap bar"]);
  });
  it("tracks sets done per exercise", () => {
    expect(exerciseProgress([{ key: "a", sets: 2 }, { key: "b", sets: 3 }], { a: [{ done: true }, { done: true }], b: [{ done: true }] } as never)).toEqual([
      { key: "a", done: 2, of: 2, complete: true }, { key: "b", done: 1, of: 3, complete: false },
    ]);
  });
});
