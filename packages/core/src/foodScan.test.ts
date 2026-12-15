import { describe, expect, it } from "vitest";
import { fitsWhatsLeft, gradeLine, matchFood, novaGroup, nutriGrade, picksFromGuess, plateChipName, plateItems, plateTotals, sizeForGrams, PLATE_PARTS, PLATE_DISHES } from "./foodScan";
import { FOODS } from "./data/foods";
import { foodFromOff } from "./barcode";
import { recipeMacros } from "./mealPlans";

describe("plate", () => {
  it("every plate food exists", () => {
    const ids = new Set(FOODS.map((f) => f.id));
    for (const p of PLATE_PARTS) for (const id of p.foods) expect(ids.has(id)).toBe(true);
    for (const id of PLATE_DISHES) expect(ids.has(id)).toBe(true);
  });
  it("scales picks by size and names the weight", () => {
    const items = plateItems([{ foodId: 1, size: "large" }, { foodId: 54, size: "small" }]);
    expect(items[0]).toMatchObject({ name: "Chicken breast, cooked, about 160 g", kcal: 264, proteinG: 49.6 });
    expect(items[1]!.name).toBe("Rice, white, cooked, about 90 g");
    expect(plateTotals(items).kcal).toBe(264 + 117);
  });
  it("skips unknown foods", () => {
    expect(plateItems([{ foodId: 99999, size: "medium" }])).toEqual([]);
  });
  it("short chip names", () => {
    expect(plateChipName(1)).toBe("Chicken breast");
    expect(plateChipName(54)).toBe("Rice, white");
  });
});

describe("AI guesses to picks", () => {
  it("matches names to everyday foods", () => {
    expect(matchFood("grilled chicken breast")?.id).toBe(1);
    expect(matchFood("salmon")?.id).toBe(11);
    expect(matchFood("broccoli florets")?.id).toBe(81);
    expect(matchFood("xyzzy")).toBeNull();
  });
  it("picks the nearest size", () => {
    const chicken = FOODS.find((f) => f.id === 1)!;
    expect(sizeForGrams(chicken, 170)).toBe("large");
    expect(sizeForGrams(chicken, 100)).toBe("medium");
    expect(sizeForGrams(chicken, 50)).toBe("small");
    expect(sizeForGrams(chicken, null)).toBe("medium");
  });
  it("keeps what it can't match by name, and no duplicates", () => {
    const r = picksFromGuess([{ name: "chicken breast", grams: 150 }, { name: "chicken", grams: 50 }, { name: "mystery sauce xq" }]);
    expect(r.picks).toEqual([{ foodId: 1, size: "large" }]);
    expect(r.unmatched).toEqual(["mystery sauce xq"]);
  });
});

describe("food grades", () => {
  it("reads Nutri-Score and NOVA", () => {
    expect(nutriGrade("B")).toBe("b");
    expect(nutriGrade("unknown")).toBeNull();
    expect(novaGroup("4")).toBe(4);
    expect(novaGroup(7)).toBeNull();
  });
  it("words the grade", () => {
    expect(gradeLine("a", 1)).toBe("Nutri-Score A: a great everyday choice.");
    expect(gradeLine("d", 4)).toBe("Nutri-Score D: best as a treat. Ultra-processed, so it may fill you up less.");
    expect(gradeLine(null, null)).toBeNull();
  });
  it("comes through from Open Food Facts", () => {
    const f = foodFromOff("5000000000000", { product_name: "Oat bar", nutriscore_grade: "c", nova_group: 4, nutriments: { "energy-kcal_100g": 400 } });
    expect(f).toMatchObject({ grade: "c", nova: 4 });
  });
});

describe("fitsWhatsLeft", () => {
  it("only suggests recipes that fit the calories left", () => {
    const picks = fitsWhatsLeft({ kcal: 600, proteinG: 40 }, "dinner");
    expect(picks.length).toBe(3);
    for (const p of picks) expect(p.kcal).toBeLessThanOrEqual(630);
    expect(picks[0]!.kcal).toBe(recipeMacros(picks[0]!.recipe).kcal);
  });
  it("nothing when there's little left", () => {
    expect(fitsWhatsLeft({ kcal: 100, proteinG: 10 }, "dinner")).toEqual([]);
  });
  it("respects the diet", () => {
    for (const p of fitsWhatsLeft({ kcal: 700, proteinG: 30 }, "lunch", { diet: ["Vegan"], n: 10 })) expect(p.recipe.tags).toContain("Vegan");
  });
  it("prefers protein when protein is short", () => {
    const [top] = fitsWhatsLeft({ kcal: 700, proteinG: 50 }, "dinner");
    expect(top!.proteinG).toBeGreaterThanOrEqual(30);
  });
});
