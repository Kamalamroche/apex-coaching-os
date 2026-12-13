import { describe, expect, it } from "vitest";
import { applyWorkoutCommand, parseWorkoutCommand } from "./workoutCommand";
import { EXERCISES } from "./data/exercises";
import type { Workout, WorkoutItem } from "./types";

const ex = (re: RegExp) => EXERCISES.find((e) => re.test(e.name))!.id;
const item = (key: string, exerciseId: number, sets: number, reps: string, kg: number, extra: Partial<WorkoutItem> = {}): WorkoutItem =>
  ({ key, group: "A", exerciseId, sets, reps, kg, rpe: 7, restSeconds: 120, lastTime: "", ...extra });
const w: Workout = {
  name: "Upper body", week: 1, ofWeeks: 4, minutes: 45,
  items: [
    item("a", ex(/^Dumbbell Bench Press$/), 4, "8", 80),
    item("b", ex(/^Barbell Back Squat$/), 3, "6-8", 100),
    item("c", ex(/^Plank$/), 3, "40s", 0),
  ],
};
const run = (t: string) => applyWorkoutCommand(w, parseWorkoutCommand(t)).items;

describe("parseWorkoutCommand", () => {
  it("reads several changes in one line, carrying the direction", () => {
    const c = parseWorkoutCommand("Increase sets by 1, reps by 2");
    expect(c.ops).toEqual([{ field: "sets", mode: "by", amount: 1 }, { field: "reps", mode: "by", amount: 2 }]);
    expect(c.unknown).toEqual([]);
  });
  it("reads weights, percentages, rest and RPE", () => {
    expect(parseWorkoutCommand("add 2.5 kg to everything").ops).toEqual([{ field: "kg", mode: "by", amount: 2.5 }]);
    expect(parseWorkoutCommand("10% lighter on squats").ops).toEqual([{ field: "kg", mode: "pct", amount: -10, only: "squat" }]);
    expect(parseWorkoutCommand("Rest 90s, RPE 8").ops).toEqual([{ field: "rest", mode: "to", amount: 90 }, { field: "rpe", mode: "to", amount: 8 }]);
    expect(parseWorkoutCommand("rest 2 min").ops).toEqual([{ field: "rest", mode: "to", amount: 120 }]);
    expect(parseWorkoutCommand("one less set").ops).toEqual([{ field: "sets", mode: "by", amount: -1 }]);
    expect(parseWorkoutCommand("sets to 5").ops).toEqual([{ field: "sets", mode: "to", amount: 5 }]);
  });
  it("lists what it could not read", () => {
    expect(parseWorkoutCommand("make it spicy").unknown).toEqual(["make it spicy"]);
  });
});

describe("applyWorkoutCommand", () => {
  it("changes every exercise, keeping holds and bodyweight as they are", () => {
    const out = run("Increase sets by 1, reps by 2, add 2.5 kg");
    expect(out.map((i) => [i.sets, i.reps, i.kg])).toEqual([[5, "10", 82.5], [4, "8-10", 102.5], [4, "40s", 0]]);
  });
  it("only touches the named exercises", () => {
    const out = run("10% lighter on squats");
    expect(out.map((i) => i.kg)).toEqual([80, 90, 0]);
  });
  it("keeps per-set plans in step", () => {
    const pyr: Workout = { ...w, items: [item("p", w.items[0]!.exerciseId, 2, "8", 80, { setPlan: [{ reps: "8", kg: 80 }, { reps: "6", kg: 85 }] })] };
    const out = applyWorkoutCommand(pyr, parseWorkoutCommand("one more set, add 5 kg")).items[0]!;
    expect(out.sets).toBe(3);
    expect(out.setPlan).toEqual([{ reps: "8", kg: 85 }, { reps: "6", kg: 90 }, { reps: "6", kg: 90 }]);
  });
});
