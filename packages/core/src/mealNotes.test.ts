import { describe, expect, it } from "vitest";
import { fromMealNoteRow, mealNoteProblem, notesOn, toMealNoteRow, type MealNote } from "./mealNotes";

const n = (id: string, day: string, meal: MealNote["meal"], at: string): MealNote => ({ id, day, meal, body: `note ${id}`, createdAt: at });

describe("meal notes", () => {
  it("finds the notes on one meal, oldest first", () => {
    const all = [n("b", "2026-12-09", "lunch", "2026-12-09T13:00:00Z"), n("a", "2026-12-09", "lunch", "2026-12-09T12:00:00Z"), n("c", "2026-12-08", "lunch", "2026-12-08T12:00:00Z"), n("d", "2026-12-09", "dinner", "2026-12-09T19:00:00Z")];
    expect(notesOn(all, "2026-12-09", "lunch").map((x) => x.id)).toEqual(["a", "b"]);
    expect(notesOn(all, "2026-12-07", "lunch")).toEqual([]);
  });
  it("checks the words and round-trips a row", () => {
    expect(mealNoteProblem("  ")).toMatch(/few words/);
    expect(mealNoteProblem("x".repeat(301))).toMatch(/300/);
    expect(mealNoteProblem("Good protein")).toBeNull();
    const x = { ...n("a", "2026-12-09", "lunch", "2026-12-09T12:00:00Z"), body: "  Good protein  " };
    expect(fromMealNoteRow(toMealNoteRow(x, "c1"))).toEqual({ ...x, body: "Good protein" });
  });
});
