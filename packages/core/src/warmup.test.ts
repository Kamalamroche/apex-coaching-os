import { describe, expect, it } from "vitest";
import { blockLabel } from "./blocks";
import type { Workout, WorkoutItem } from "./types";
import { isSuperset, isWarmup, nextGroupLetter, relabelGroups, splitWarmup, toggleWarmup } from "./workout";

const it_ = (key: string, group: string, o: Partial<WorkoutItem> = {}): WorkoutItem => ({ key, group, exerciseId: 1, sets: 3, reps: "8", kg: 60, rpe: 8, restSeconds: 90, lastTime: "", ...o });
const day = (items: WorkoutItem[]): Workout => ({ name: "Day", week: 1, ofWeeks: 4, minutes: 45, items });

describe("warm-up", () => {
  it("moves an exercise into the warm-up at the top, without load or rest", () => {
    const w = toggleWarmup(day([it_("a", "A"), it_("b", "B"), it_("c", "C", { setPlan: [{ reps: "5", kg: 80 }] })]), "c");
    expect(w.items.map((x) => `${x.key}:${x.group}`)).toEqual(["c:W1", "a:A", "b:B"]);
    expect(w.items[0]).toMatchObject({ kg: 0, restSeconds: 0 });
    expect(w.items[0]?.setPlan).toBeUndefined();
  });
  it("adds to the end of the warm-up and moves back out to the first block", () => {
    let w = toggleWarmup(toggleWarmup(day([it_("a", "A"), it_("b", "B"), it_("c", "C")]), "b"), "c");
    expect(w.items.map((x) => `${x.key}:${x.group}`)).toEqual(["b:W1", "c:W2", "a:A"]);
    w = toggleWarmup(w, "b");
    expect(w.items.map((x) => `${x.key}:${x.group}`)).toEqual(["c:W1", "b:A", "a:B"]);
  });
  it("keeps warm-ups first and never letters a block W", () => {
    const many = Array.from({ length: 24 }, (_, n) => it_(`k${n}`, n % 2 ? "B" : "A"));
    const out = relabelGroups([it_("w", "W1"), ...many]);
    expect(out[0]?.group).toBe("W1");
    expect(out.filter((x) => !isWarmup(x)).some((x) => x.group === "W")).toBe(false);
    expect(nextGroupLetter(out)).toBe("Z");
  });
  it("splits the warm-up from the session and names the block", () => {
    const { warmup, main } = splitWarmup(day([it_("w1", "W1"), it_("w2", "W2"), it_("a", "A")]));
    expect(warmup.map((x) => x.key)).toEqual(["w1", "w2"]);
    expect(main.items.map((x) => x.key)).toEqual(["a"]);
    expect(blockLabel(warmup)).toBe("Warm-up");
    expect(isSuperset(warmup[0] as WorkoutItem)).toBe(false);
  });
});
