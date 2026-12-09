import { describe, expect, it } from "vitest";
import { greeting, homeDay, homeLevel } from "./home";
import type { FoodEntry, Habit } from "./lifestyle";

const DAY = "2026-12-09"; // a Wednesday
const habit = (id: string, kind: Habit["kind"], title: string): Habit => ({ id, kind, title, days: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-01T00:00:00Z" });
const food = (kcal: number, proteinG: number, meal: FoodEntry["meal"] = "lunch", day = DAY): FoodEntry => ({ id: `${meal}${kcal}`, day, meal, name: "x", kcal, proteinG, carbsG: 0, fatG: 0 });
const empty = { habits: [], ticks: [], water: [], food: [], targets: null };

describe("homeLevel", () => {
  it("bands the fill", () => {
    expect(homeLevel(0)).toBe("low");
    expect(homeLevel(0.4)).toBe("mid");
    expect(homeLevel(0.7)).toBe("high");
    expect(homeLevel(1)).toBe("done");
    expect(homeLevel(Number.NaN)).toBe("low");
  });
});

describe("homeDay", () => {
  it("reads water against the water habit's goal", () => {
    const d = homeDay({ ...empty, habits: [habit("w", "water", "Drink 2 L of water")], water: [{ id: "1", day: DAY, ml: 500, at: `${DAY}T09:00:00Z` }, { id: "2", day: "2026-12-08", ml: 900, at: "2026-12-08T09:00:00Z" }] }, DAY);
    expect(d.water).toEqual({ ml: 500, goal: 2000, pct: 0.25, level: "low" });
  });
  it("uses 2.5 L with no water habit", () => {
    expect(homeDay(empty, DAY).water.goal).toBe(2500);
  });
  it("has no fuel card with no food log and no targets", () => {
    expect(homeDay(empty, DAY).fuel).toBeNull();
  });
  it("leads fuel with protein when the coach set targets", () => {
    const d = homeDay({ ...empty, food: [food(600, 40), food(300, 20, "breakfast")], targets: { kcal: 2000, proteinG: 120, carbsG: 0, fatG: 0, note: "" } }, DAY);
    expect(d.fuel).toMatchObject({ kcal: 900, kcalTarget: 2000, proteinG: 60, proteinTarget: 120, pct: 0.5, meals: 2, level: "mid" });
  });
  it("falls back to meals out of three", () => {
    const d = homeDay({ ...empty, food: [food(500, 10, "breakfast"), food(500, 10, "dinner", "2026-12-08")] }, DAY);
    expect(d.fuel?.pct).toBeCloseTo(1 / 3);
  });
  it("counts today's habits", () => {
    const d = homeDay({ ...empty, habits: [habit("a", "steps", "Walk"), habit("b", "sleep", "Bed")], ticks: [{ habitId: "a", day: DAY }, { habitId: "b", day: "2026-12-08" }] }, DAY);
    expect(d.habits).toEqual({ done: 1, due: 2, pct: 0.5, level: "mid" });
  });
});

describe("greeting", () => {
  it("follows the clock", () => {
    expect(greeting(8)).toBe("Good morning");
    expect(greeting(13)).toBe("Good afternoon");
    expect(greeting(21)).toBe("Good evening");
  });
});
