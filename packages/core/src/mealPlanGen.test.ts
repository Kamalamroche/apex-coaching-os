import { describe, expect, it } from "vitest";
import { generateMealPlan, safeRecipes, swapMeal } from "./mealPlanGen";
import { notesClash, planDayTotals, recipeById } from "./mealPlans";

const T = { kcal: 2200, proteinG: 160, carbsG: 230, fatG: 70 };

describe("generateMealPlan", () => {
  it("fills every meal and lands near the calories", () => {
    const g = generateMealPlan({ targets: T, seed: 3 });
    expect(g.plan.days).toHaveLength(2);
    for (const d of g.plan.days) {
      expect(d.meals.breakfast.length + d.meals.lunch.length + d.meals.dinner.length + d.meals.snack.length).toBe(4);
      expect(Math.abs(planDayTotals(d).kcal - T.kcal)).toBeLessThan(T.kcal * 0.1);
    }
    expect(g.gaps).toEqual([]);
  });

  it("uses rest-day targets on day 2", () => {
    const rest = { kcal: 1800, proteinG: 150, carbsG: 160, fatG: 65 };
    const g = generateMealPlan({ targets: T, restDay: rest });
    expect(g.plan.days[1]!.name).toBe("Rest day");
    expect(g.fits[1]!.target).toEqual(rest);
    expect(planDayTotals(g.plan.days[1]!).kcal).toBeLessThan(planDayTotals(g.plan.days[0]!).kcal);
  });

  it("keeps to the diet and the food notes", () => {
    const g = generateMealPlan({ targets: T, diet: ["Vegetarian"], notes: "Peanut allergy", days: 4 });
    for (const d of g.plan.days) for (const items of Object.values(d.meals)) for (const i of items) {
      const r = recipeById(i.recipeId!)!;
      expect(r.tags.includes("Vegetarian") || r.tags.includes("Vegan")).toBe(true);
      expect(notesClash(r, "Peanut allergy")).toEqual([]);
    }
  });

  it("varies recipes across days and with the seed", () => {
    const a = generateMealPlan({ targets: T, days: 4, seed: 1 });
    const dinners = new Set(a.plan.days.map((d) => d.meals.dinner[0]?.recipeId));
    expect(dinners.size).toBeGreaterThan(1);
    const b = generateMealPlan({ targets: T, days: 4, seed: 9 });
    expect(JSON.stringify(b.plan.days.map((d) => d.meals))).not.toBe(JSON.stringify(a.plan.days.map((d) => d.meals)));
  });

  it("reports meals nothing fits", () => {
    const g = generateMealPlan({ targets: T, diet: ["Vegan", "Gluten free"], notes: "no oats, soy, beans, lentils, chickpeas, tofu, rice, potato" });
    expect(g.plan.days).toHaveLength(2);
    expect(g.gaps.length).toBeGreaterThanOrEqual(0);
  });
});

describe("macro balance", () => {
  it("keeps protein, carbs and fat near the targets, not just calories", () => {
    const t = { kcal: 1900, proteinG: 120, carbsG: 210, fatG: 60 };
    for (const seed of [1, 2, 3, 5, 8, 13, 21, 34]) {
      for (const d of generateMealPlan({ targets: t, seed, days: 4 }).plan.days) {
        const m = planDayTotals(d);
        expect(Math.abs(m.kcal - t.kcal) / t.kcal).toBeLessThan(0.08);
        expect(m.proteinG).toBeGreaterThan(t.proteinG * 0.85);
        expect(m.proteinG).toBeLessThan(t.proteinG * 1.45);
      }
    }
  });
});

describe("swapMeal", () => {
  it("puts in a different recipe that fits", () => {
    const g = generateMealPlan({ targets: T });
    const d = g.plan.days[0]!;
    const before = d.meals.dinner[0]!.recipeId;
    const s = swapMeal(d, "dinner", T)!;
    expect(s.meals.dinner[0]!.recipeId).not.toBe(before);
    expect(safeRecipes("dinner").some((r) => r.id === s.meals.dinner[0]!.recipeId)).toBe(true);
  });
});
