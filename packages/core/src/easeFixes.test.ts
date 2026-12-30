import { describe, expect, it } from "vitest";
import { filterMenu, previousShort, tipDismissed, tipShouldShow } from "./easeFixes";

describe("previousShort", () => {
  it("shortens last time", () => {
    expect(previousShort("67.5 kg × 5 @ RPE 7")).toBe("67.5×5");
    expect(previousShort("35 s")).toBe("35 s");
    expect(previousShort("8 reps @ RPE 6")).toBe("8");
    expect(previousShort("First time")).toBeNull();
    expect(previousShort("New exercise")).toBeNull();
    expect(previousShort("")).toBeNull();
  });
});

describe("swipe tips", () => {
  const day = 86_400_000;
  it("shows until dismissed, returns after a week if never swiped, at most twice", () => {
    expect(tipShouldShow(null, false, 0)).toBe(true);
    let raw = tipDismissed(null, 0);
    expect(tipShouldShow(raw, false, 3 * day)).toBe(false);
    expect(tipShouldShow(raw, false, 7 * day)).toBe(true);
    expect(tipShouldShow(raw, true, 7 * day)).toBe(false);
    raw = tipDismissed(raw, 7 * day);
    expect(tipShouldShow(raw, false, 14 * day)).toBe(true);
    raw = tipDismissed(raw, 14 * day);
    expect(tipShouldShow(raw, false, 60 * day)).toBe(false);
  });
  it("keeps old dismissals hidden", () => {
    expect(tipShouldShow("1", false, 99 * day)).toBe(false);
  });
});

describe("filterMenu", () => {
  const m = [["food", "Food", "Log meals and macros"], ["settings", "Settings", "Units and language"]] as const;
  it("matches title or line, every word", () => {
    expect(filterMenu(m, "").length).toBe(2);
    expect(filterMenu(m, "macros").map((x) => x[0])).toEqual(["food"]);
    expect(filterMenu(m, "units lang").map((x) => x[0])).toEqual(["settings"]);
    expect(filterMenu(m, "zzz")).toEqual([]);
    expect(filterMenu([["food", "Nutrition", "1,200 kcal logged today"]] as const, "food").length).toBe(1);
    expect(filterMenu([["habits", "Habits", "2 of 3 done"]] as const, "water").length).toBe(1);
  });
});
