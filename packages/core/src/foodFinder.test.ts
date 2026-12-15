import { describe, expect, it } from "vitest";
import { applyFinder, dedupeRows, macroStripe, rowFromEntry, rowFromFood, splitServing, trayLine } from "./foodFinder";

describe("splitServing", () => {
  it("takes the serving off the end of the name", () => {
    expect(splitServing("Chicken breast, cooked, 100 g")).toEqual({ name: "Chicken breast, cooked", serving: "100 g" });
    expect(splitServing("Milk, semi-skimmed, 200 ml")).toEqual({ name: "Milk, semi-skimmed", serving: "200 ml" });
    expect(splitServing("Rice, about 150 g")).toEqual({ name: "Rice", serving: "about 150 g" });
    expect(splitServing("Egg × 2")).toEqual({ name: "Egg", serving: "× 2" });
  });
  it("leaves names without a serving alone", () => {
    expect(splitServing("Chicken curry with rice")).toEqual({ name: "Chicken curry with rice", serving: null });
    expect(splitServing("Protein bar, 2 pack chocolate")).toEqual({ name: "Protein bar, 2 pack chocolate", serving: null });
  });
});

const chicken = rowFromFood({ id: 1, name: "Chicken breast, cooked, 100 g", kcal: 165, protein: 31, carbs: 0, fat: 4 }, "apex");
const rice = rowFromFood({ id: 2, name: "Brown rice, 100 g", kcal: 216, protein: 5, carbs: 45, fat: 2 }, "apex");
const curry = rowFromFood({ id: 3, name: "Chicken curry with rice", kcal: 650, protein: 35, carbs: 80, fat: 20, grams: 450 }, "apex");

describe("applyFinder", () => {
  it("filters high protein, light and low carb", () => {
    expect(applyFinder([chicken, rice, curry], ["protein"]).map((r) => r.name)).toEqual(["Chicken breast, cooked"]);
    expect(applyFinder([chicken, rice, curry], ["light"]).map((r) => r.food?.id)).toEqual([1, 2]);
    expect(applyFinder([chicken, rice, curry], ["lowcarb", "light"]).map((r) => r.food?.id)).toEqual([1]);
  });
  it("sorts by protein or calories, and keeps the match order otherwise", () => {
    expect(applyFinder([rice, curry, chicken], [], "protein").map((r) => r.food?.id)).toEqual([3, 1, 2]);
    expect(applyFinder([rice, curry, chicken], [], "kcal").map((r) => r.food?.id)).toEqual([1, 2, 3]);
    expect(applyFinder([rice, curry, chicken], []).map((r) => r.food?.id)).toEqual([2, 3, 1]);
  });
  it("uses the food's weight when the name has no serving", () => {
    expect(curry.serving).toBe("450 g");
  });
});

describe("dedupeRows", () => {
  it("keeps the first of the same food", () => {
    const shop = { ...chicken, key: "shop-9", source: "shop" as const };
    expect(dedupeRows([chicken, shop, rice]).map((r) => r.key)).toEqual(["apex-1", "apex-2"]);
  });
});

describe("rows from the log", () => {
  it("makes rows from logged entries", () => {
    const r = rowFromEntry({ name: "Oats, 50 g", kcal: 188, proteinG: 7, carbsG: 32, fatG: 4 }, "recent", 3);
    expect(r).toMatchObject({ name: "Oats", serving: "50 g", source: "recent", food: null });
  });
});

describe("macroStripe and trayLine", () => {
  it("gives calorie shares and handles empty foods", () => {
    const s = macroStripe({ proteinG: 31, carbsG: 0, fatG: 4 });
    expect(s.protein + s.carbs + s.fat).toBe(100);
    expect(macroStripe({ proteinG: 0, carbsG: 0, fatG: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });
  it("sums what was added", () => {
    expect(trayLine([{ kcal: 165, proteinG: 31 }, { kcal: 216.4, proteinG: 5 }], "Dinner")).toBe("2 added to dinner · 381 kcal · 36 g protein");
    expect(trayLine([], "Dinner")).toBe("");
  });
});
