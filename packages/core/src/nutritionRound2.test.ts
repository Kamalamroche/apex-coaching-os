import { describe, expect, it } from "vitest";
import { coachFoodFrom, coachFoodId, coachFoodProblem, daySummary, fromCoachFoodRow, toCoachFoodRow, windowFromJson, windowLength, windowProblem, windowRatio, windowState } from "./nutritionRound2";
import { fromTargetsRow, toTargetsRow } from "./lifestyle";

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);

describe("eating window", () => {
  const w = { start: "12:00", end: "20:00" };
  it("measures and checks", () => {
    expect(windowLength(w)).toBe(480);
    expect(windowRatio(w)).toBe("16:8");
    expect(windowProblem(w)).toBeNull();
    expect(windowProblem({ start: "12:00", end: "13:00" })).toMatch(/4 hours/);
    expect(windowProblem({ start: "25:00", end: "13:00" })).toMatch(/times like/);
    expect(windowLength({ start: "20:00", end: "08:00" })).toBe(720);
  });
  it("knows when it's open", () => {
    const s = windowState(w, at(16, 40));
    expect(s.open).toBe(true);
    expect(s.minutesLeft).toBe(200);
    expect(s.line).toBe("Eating window open · closes in 3 h 20 min");
    expect(s.progress).toBeCloseTo(280 / 480);
  });
  it("knows when it's closed, across midnight", () => {
    const s = windowState(w, at(7, 0));
    expect(s.open).toBe(false);
    expect(s.minutesLeft).toBe(300);
    expect(s.line).toBe("Fasting · window opens in 5 h");
    const late = windowState({ start: "20:00", end: "02:00" }, at(1, 0));
    expect(late.open).toBe(true);
  });
  it("round-trips on the targets row and ignores junk", () => {
    const row = toTargetsRow({ kcal: 2000, proteinG: 150, carbsG: 200, fatG: 70, note: "", eatingWindow: w }, "c1");
    expect(row.eating_window).toEqual(w);
    expect(fromTargetsRow(row).eatingWindow).toEqual(w);
    expect("eating_window" in toTargetsRow({ kcal: 1, proteinG: 1, carbsG: 1, fatG: 1, note: "" }, "c1")).toBe(false);
    expect(windowFromJson({ start: "x" })).toBeNull();
    expect(windowFromJson(null)).toBeNull();
  });
});

describe("coach foods", () => {
  it("ids are stable, negative and clear of barcodes", () => {
    const id = coachFoodId("a-b-c");
    expect(id).toBe(coachFoodId("a-b-c"));
    expect(id).toBeLessThan(-1_999_999_999);
  });
  it("checks the numbers", () => {
    expect(coachFoodProblem({ name: "", kcal: 1, protein: 1, carbs: 1, fat: 1 })).toMatch(/name/);
    expect(coachFoodProblem({ name: "Protein balls", kcal: NaN, protein: 1, carbs: 1, fat: 1 })).toMatch(/numbers/);
    expect(coachFoodProblem({ name: "Protein balls", kcal: 150, protein: 8, carbs: 14, fat: 6, grams: 35 })).toBeNull();
  });
  it("round-trips the row", () => {
    const f = coachFoodFrom({ id: -123, name: "Café flat white", kcal: 110, protein: 7, carbs: 10, fat: 4, grams: 250, group: "Scanned", grade: "b" }, "u1");
    const row = toCoachFoodRow(f, "coach");
    expect(row).toMatchObject({ id: "u1", coach_id: "coach", food: { name: "Café flat white", group: "Your coach" } });
    expect("grade" in row.food).toBe(false);
    expect(fromCoachFoodRow(row)).toEqual(f);
  });
});

describe("finish my day", () => {
  const food = [{ day: "d", kcal: 900, proteinG: 70 }, { day: "d", kcal: 960, proteinG: 75 }, { day: "x", kcal: 500, proteinG: 1 }];
  it("on target with protein", () => {
    expect(daySummary(food, "d", { kcal: 1900, proteinG: 140 })).toMatchObject({ kcal: 1860, band: "on", proteinHit: true, foods: 2, line: "On target: 1,860 of 1,900 kcal, and protein hit." });
  });
  it("under and over", () => {
    expect(daySummary(food, "d", { kcal: 2500, proteinG: 180 }).line).toBe("640 kcal under: 1,860 of 2,500 kcal, protein 145 of 180 g.");
    expect(daySummary(food, "d", { kcal: 1500, proteinG: 0 }).band).toBe("over");
  });
  it("without targets", () => {
    expect(daySummary(food, "d", null)).toMatchObject({ band: "none", line: "1,860 kcal and 145 g protein logged." });
  });
});
