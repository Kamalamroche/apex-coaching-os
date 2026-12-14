import { describe, expect, it } from "vitest";
import { EXERCISES } from "./data/exercises";
import { bulkScope, exerciseCount, fileInto, folderCounts, folderNameProblem, inFolder, nextFolderPosition, sortFolders, withoutFolder, type ExerciseFolder } from "./exerciseFolders";

const folders: ExerciseFolder[] = [
  { id: "b", name: "Mobility", position: 2 },
  { id: "a", name: "Warm-ups", position: 1 },
];
const [e1, e2, e3] = EXERCISES as [typeof EXERCISES[0], typeof EXERCISES[0], typeof EXERCISES[0]];

describe("exercise folders", () => {
  it("checks folder names", () => {
    expect(folderNameProblem("  ", folders)).toMatch(/name/);
    expect(folderNameProblem("x".repeat(41), folders)).toMatch(/40/);
    expect(folderNameProblem("warm-UPS ", folders)).toMatch(/already/);
    expect(folderNameProblem("Warm-ups", folders, "a")).toBeNull();
    expect(folderNameProblem("Core", folders)).toBeNull();
  });
  it("caps the number of folders but still allows a rename", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: String(i), name: `F${i}`, position: i }));
    expect(folderNameProblem("New", many)).toMatch(/60/);
    expect(folderNameProblem("New", many, "3")).toBeNull();
  });
  it("orders folders and places new ones last", () => {
    expect(sortFolders(folders).map((f) => f.id)).toEqual(["a", "b"]);
    expect(nextFolderPosition(folders)).toBe(3);
    expect(nextFolderPosition([])).toBe(1);
  });
  it("files, filters and counts", () => {
    const filed = fileInto(new Map(), [e1.id, e2.id], "a");
    expect(inFolder([e1, e2, e3], filed, "a").map((e) => e.id)).toEqual([e1.id, e2.id]);
    expect(inFolder([e1, e2, e3], filed, "none").map((e) => e.id)).toEqual([e3.id]);
    expect(inFolder([e1, e2, e3], filed, "all")).toHaveLength(3);
    expect(folderCounts([e1, { ...e2, archived: true }, e3], filed).get("a")).toBe(1);
    const moved = fileInto(filed, [e2.id], null);
    expect(moved.has(e2.id)).toBe(false);
    expect(filed.has(e2.id)).toBe(true);
  });
  it("keeps exercises when a folder goes", () => {
    const filed = fileInto(fileInto(new Map(), [e1.id], "a"), [e2.id], "b");
    expect([...withoutFolder(filed, "a")]).toEqual([[e2.id, "b"]]);
  });
  it("splits a selection into own and APEX", () => {
    const own = { ...e3, id: 100001, ownerId: "c" };
    const s = bulkScope([e1, own], (e) => e.id < 100000);
    expect(s.own.map((e) => e.id)).toEqual([100001]);
    expect(s.apex.map((e) => e.id)).toEqual([e1.id]);
    expect(exerciseCount(1)).toBe("1 exercise");
    expect(exerciseCount(3)).toBe("3 exercises");
  });
});
