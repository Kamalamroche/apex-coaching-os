import { describe, expect, it } from "vitest";
import { exerciseById } from "./library";
import { defaultBarFor, describePlates, isTrapBar, loadPlates, plateCounts, usesPlates } from "./plates";

describe("plate calculator", () => {
  it("loads the fewest plates per side, heaviest first", () => {
    expect(loadPlates(100, 20)).toEqual({ perSide: [25, 15], totalKg: 100, shortKg: 0 });
    expect(loadPlates(142.5, 20).perSide).toEqual([25, 25, 10, 1.25]);
    expect(loadPlates(70, 25).perSide).toEqual([20, 2.5]);
  });

  it("uses the nearest lighter load when the target can't be made exactly", () => {
    expect(loadPlates(71, 20)).toEqual({ perSide: [25], totalKg: 70, shortKg: 1 });
  });

  it("shows an empty bar at or below the bar's weight", () => {
    expect(loadPlates(20, 20).perSide).toEqual([]);
    expect(loadPlates(10, 20)).toMatchObject({ perSide: [], totalKg: 20, shortKg: 0 });
    expect(loadPlates(Number.NaN, 20).perSide).toEqual([]);
    expect(describePlates([])).toBe("Empty bar");
  });

  it("only applies to plate-loaded equipment, with a heavier trap bar", () => {
    expect(usesPlates(exerciseById(15))).toBe(true);
    expect(usesPlates(exerciseById(9))).toBe(false);
    expect(defaultBarFor(exerciseById(15))).toBe(25);
    expect(defaultBarFor(exerciseById(1))).toBe(20);
  });
});

describe("trap bar and plate counts", () => {
  it("spots a trap bar whatever the wording", () => {
    expect(isTrapBar({ equipment: "Trap Bar" })).toBe(true);
    expect(isTrapBar({ equipment: "Barbell", name: "Hex Bar Deadlift" })).toBe(true);
    expect(isTrapBar({ equipment: "Barbell", name: "Back Squat" })).toBe(false);
    expect(defaultBarFor({ equipment: "trap bar" })).toBe(25);
    expect(usesPlates({ equipment: "Trap Bar" })).toBe(true);
  });
  it("groups plates per side", () => {
    expect(plateCounts([20, 20, 2.5])).toEqual([{ kg: 20, n: 2 }, { kg: 2.5, n: 1 }]);
    expect(plateCounts([])).toEqual([]);
  });
});
