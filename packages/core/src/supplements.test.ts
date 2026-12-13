import { describe, expect, it } from "vitest";
import { SUPPLEMENT_STARTERS, supplementPhoto, cleanSupplements, isTaken, supplementAdherence, supplementParts, supplementProblem, supplementsDue, takenOn, toggleSupplementTick, fromSupplementPlanRow, toSupplementPlanRow, type Supplement } from "./supplements";
import { RECIPES } from "./data/recipes";
import { recipeOfTheDay, searchRecipes } from "./mealPlans";

const plan: Supplement[] = [
  { id: "mag", name: "Magnesium", dose: "300 mg", when: "bed" },
  { id: "cre", name: "Creatine", dose: "5 g", when: "breakfast" },
  { id: "pre", name: "Electrolytes", dose: "1 sachet", when: "pre", trainingOnly: true },
];

describe("supplements", () => {
  it("lists the day's supplements in the order of the day, training-only ones on training days", () => {
    expect(supplementsDue(plan, true).map((s) => s.id)).toEqual(["cre", "pre", "mag"]);
    expect(supplementsDue(plan, false).map((s) => s.id)).toEqual(["cre", "mag"]);
    expect(supplementsDue(plan, null).map((s) => s.id)).toEqual(["cre", "pre", "mag"]);
  });

  it("groups into morning, training and evening, leaving empty parts out", () => {
    expect(supplementParts(supplementsDue(plan, false)).map((p) => p.part)).toEqual(["Morning", "Evening"]);
    expect(supplementParts(supplementsDue(plan, true)).map((p) => p.items.length)).toEqual([1, 1, 1]);
  });

  it("ticks and unticks one day without touching others", () => {
    let t = toggleSupplementTick([], "cre", "2026-12-09", true);
    t = toggleSupplementTick(t, "cre", "2026-12-09", true);
    t = toggleSupplementTick(t, "mag", "2026-12-08", true);
    expect(t).toHaveLength(2);
    expect(isTaken(t, "cre", "2026-12-09")).toBe(true);
    t = toggleSupplementTick(t, "cre", "2026-12-09", false);
    expect(isTaken(t, "cre", "2026-12-09")).toBe(false);
    expect(isTaken(t, "mag", "2026-12-08")).toBe(true);
  });

  it("counts what was taken and the coach's adherence", () => {
    const ticks = [{ supplementId: "cre", day: "2026-12-08" }, { supplementId: "mag", day: "2026-12-08" }, { supplementId: "cre", day: "2026-12-09" }];
    expect(takenOn(supplementsDue(plan, false), ticks, "2026-12-09")).toEqual({ taken: 1, due: 2 });
    const a = supplementAdherence(plan, ticks, ["2026-12-08", "2026-12-09"], () => false);
    expect(a).toEqual({ pct: 75, taken: 3, due: 4, perfectDays: 1 });
    expect(supplementAdherence([], ticks, ["2026-12-08"]).pct).toBeNull();
  });

  it("checks what the coach writes", () => {
    expect(supplementProblem({ name: "", dose: "5 g" })).toMatch(/name/);
    expect(supplementProblem({ name: "Creatine", dose: " " })).toMatch(/dose/);
    expect(supplementProblem({ name: "Creatine", dose: "5 g" })).toBeNull();
  });

  it("cleans what comes back from storage and round-trips a row", () => {
    const raw = [{ id: "a", name: "Zinc", dose: "15 mg", when: "nonsense", note: "  " }, { name: "no id" }, null, "x"];
    expect(cleanSupplements(raw)).toEqual([{ id: "a", name: "Zinc", dose: "15 mg", when: "breakfast" }]);
    expect(cleanSupplements("nope")).toEqual([]);
    expect(fromSupplementPlanRow(toSupplementPlanRow(plan, "c1"))).toEqual(plan);
    expect(fromSupplementPlanRow(null)).toEqual([]);
  });
});

describe("recipe gallery helpers", () => {
  it("searches names and ingredients, every word", () => {
    expect(searchRecipes(RECIPES, "")).toHaveLength(RECIPES.length);
    const oats = searchRecipes(RECIPES, "berry oats");
    expect(oats.some((r) => r.id === "r-protein-oats")).toBe(true);
    expect(searchRecipes(RECIPES, "blueberries").some((r) => r.id === "r-protein-oats")).toBe(true);
    expect(searchRecipes(RECIPES, "zzzz")).toEqual([]);
  });

  it("features one recipe for the meal, steady for a seed", () => {
    const a = recipeOfTheDay(RECIPES, "lunch", 9);
    expect(a?.meal).toBe("lunch");
    expect(recipeOfTheDay(RECIPES, "lunch", 9)?.id).toBe(a?.id);
    expect(recipeOfTheDay([], "lunch", 1)).toBeNull();
  });
});

describe("supplementPhoto", () => {
  it("matches the coach's free-text names, with a general picture for the rest", () => {
    expect(supplementPhoto("Creatine monohydrate")).toBe("/supplements/creatine.webp");
    expect(supplementPhoto("Vitamin D3")).toBe("/supplements/vitamin-d.webp");
    expect(supplementPhoto("Casein protein")).toBe("/supplements/casein.webp");
    expect(supplementPhoto("Whey protein")).toBe("/supplements/whey.webp");
    expect(supplementPhoto("Ashwagandha")).toBe("/supplements/generic.webp");
  });
  it("has a picture for every starter", () => {
    for (const s of SUPPLEMENT_STARTERS) expect(supplementPhoto(s.name)).not.toBe("/supplements/generic.webp");
  });
});
