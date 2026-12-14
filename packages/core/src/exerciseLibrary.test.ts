import { afterEach, describe, expect, it } from "vitest";
import { EXERCISES } from "./data/exercises";
import {
  activeFilterCount, copyName, draftFrom, exerciseDraftProblem, draftToExercise, emptyDraft, filterExercises, fromExerciseRow, lines, searchWords, toExerciseRow,
} from "./exerciseLibrary";
import { allExercises, exerciseById, isKnownExercise, registerExercises, unregisterExercise } from "./library";

const mine = draftToExercise({ ...emptyDraft("Landmine Rotation"), category: "Core", pattern: "Core", equipment: "Landmine", youtubeUrl: "https://youtu.be/dQw4w9WgXcQ" }, 100001, "coach-1");

afterEach(() => unregisterExercise(100001));

describe("filterExercises", () => {
  it("combines filters", () => {
    const rows = filterExercises(EXERCISES, { equipment: "Dumbbell", pattern: "Hinge" });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((e) => e.equipment === "Dumbbell" && e.pattern === "Hinge")).toBe(true);
  });
  it("expands gym shorthand", () => {
    expect(searchWords("db rdl")).toEqual(["dumbbell", "romanian deadlift"]);
    expect(filterExercises(EXERCISES, { query: "db" }).every((e) => `${e.name} ${e.equipment} ${e.aliases.join(" ")}`.toLowerCase().includes("dumbbell"))).toBe(true);
  });
  it("filters by source, video and saved", () => {
    const list = [mine, ...EXERCISES];
    const saved = new Set([1]);
    expect(filterExercises(list, { source: "Mine", saved }).map((e) => e.id)).toEqual([100001, 1]);
    expect(filterExercises(list, { source: "APEX" }).some((e) => e.id === 100001)).toBe(false);
    expect(filterExercises(list, { withVideo: true }).every((e) => e.video || e.youtubeId)).toBe(true);
    expect(filterExercises(list, { savedOnly: true, saved }).map((e) => e.id)).toEqual([1]);
    expect(filterExercises([{ ...mine, archived: true }], {})).toEqual([]);
    expect(activeFilterCount({ area: "Legs", source: "All", withVideo: true })).toBe(2);
  });
});

describe("trainer exercises", () => {
  it("round-trips through a database row", () => {
    const row = toExerciseRow({ ...draftFrom(mine), steps: lines("Brace\n\nRotate") }, "coach-1");
    expect(row.source).toBe("youtube");
    expect(row.youtube_id).toBe("dQw4w9WgXcQ");
    expect(row.pattern).toBe("core");
    const back = fromExerciseRow({ ...row, id: 100002, aliases: null, focus: null, archived_at: null });
    expect(back).toMatchObject({ id: 100002, name: "Landmine Rotation", pattern: "Core", category: "Core", source: "youtube", ownerId: "coach-1", steps: ["Brace", "Rotate"] });
  });
  it("checks a draft", () => {
    expect(exerciseDraftProblem(emptyDraft(""))).toMatch(/name/);
    expect(exerciseDraftProblem({ ...emptyDraft("Row"), youtubeUrl: "https://vimeo.com/1" })).toMatch(/YouTube/);
    expect(exerciseDraftProblem(emptyDraft("Row"))).toBeNull();
    expect(copyName("Row")).toBe("Row (copy)");
    expect(copyName("Row (copy)")).toBe("Row (copy)");
  });
  it("registers so every screen can find it by id", () => {
    expect(isKnownExercise(100001)).toBe(false);
    registerExercises([mine]);
    expect(exerciseById(100001).name).toBe("Landmine Rotation");
    expect(allExercises()[0]?.id).toBe(100001);
    registerExercises([{ ...mine, archived: true }]);
    expect(allExercises().some((e) => e.id === 100001)).toBe(false);
    expect(exerciseById(100001).archived).toBe(true);
  });
});

describe("gym shared exercises", () => {
  const base = draftToExercise({ ...emptyDraft("Sled Push Drill"), shared: true }, 100050, "c1");
  const theirs = { ...base, teamFrom: "Amara Okafor", upload: { path: "c2/x.mp4", posterPath: null, seconds: 20, bytes: 1000 } };
  it("keeps the shared flag through the database row", () => {
    expect(base.shared).toBe(true);
    expect(draftToExercise(emptyDraft("Private One"), 100051, "c1").shared).toBeUndefined();
  });
  it("copies a colleague's exercise as private, without their clip", () => {
    const d = draftFrom(theirs);
    expect(d.shared).toBe(false);
    expect(d.upload).toBeNull();
    expect(draftFrom(base).shared).toBe(true);
  });
  it("filters Mine and Gym apart", () => {
    const list = [base, theirs];
    expect(filterExercises(list, { source: "Mine" }).map((e) => e.teamFrom ?? "me")).toEqual(["me"]);
    expect(filterExercises(list, { source: "Gym" })).toHaveLength(2);
    expect(filterExercises([{ ...base, shared: false }], { source: "Gym" })).toHaveLength(0);
  });
});
