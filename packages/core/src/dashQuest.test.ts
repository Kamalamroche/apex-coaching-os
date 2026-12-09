import { describe, expect, it } from "vitest";
import { DASH_REWARDS, EPIC_FROM, boxDraft, collectionLine, dashQuest, dashRace, isNewThisMonth, openDashBox, raceDraft, rewardsFor, unlockedMoves, PITY_EVERY } from "./dashQuest";

describe("dashQuest", () => {
  it("is the coach's session on a training day", () => {
    const q = dashQuest({ day: "2026-12-09", plannedToday: true, coach: "Kamal Amroche", water: { ml: 0, goal: 2500 } })!;
    expect(q.id).toBe("session");
    expect(q.title).toBe("Finish Kamal's session");
    expect(q.done).toBe(false);
    expect(dashQuest({ day: "2026-12-09", plannedToday: true, trainedToday: true })!.done).toBe(true);
  });
  it("picks one of the client's own things on a rest day, the same all day", () => {
    const input = { day: "2026-12-10", water: { ml: 1200, goal: 2500 }, habits: { done: 2, due: 4 }, rings: { closed: 1, total: 3 } };
    const a = dashQuest(input)!;
    expect(["water", "habits", "rings"]).toContain(a.id);
    expect(dashQuest(input)!.id).toBe(a.id);
    const ids = new Set(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"].map((day) => dashQuest({ ...input, day })!.id));
    expect(ids.size).toBeGreaterThan(1);
  });
  it("reads progress and done", () => {
    const q = dashQuest({ day: "x", water: { ml: 2600, goal: 2500 } })!;
    expect(q).toMatchObject({ id: "water", progress: 1, done: true, title: "Drink 2.5 L of water" });
    expect(dashQuest({ day: "x", habits: { done: 1, due: 4 } })).toMatchObject({ detail: "1 of 4 ticked", progress: 0.25, done: false });
  });
  it("is null with nothing to set", () => {
    expect(dashQuest({ day: "x" })).toBeNull();
  });
});

describe("openDashBox", () => {
  it("is stable for the same box", () => {
    expect(openDashBox("2026-12-09", [], 0).id).toBe(openDashBox("2026-12-09", [], 0).id);
  });
  it("gives something new first, keeps epics for later, and fills the collection", () => {
    const owned: string[] = [];
    let repeats = 0;
    for (let i = 0; i < 30; i++) {
      const r = openDashBox(`day-${i}`, owned, i);
      if (i + 1 < EPIC_FROM) expect(r.rarity).not.toBe("epic");
      if (owned.includes(r.id)) repeats++; else owned.push(r.id);
    }
    expect(owned.length).toBe(rewardsFor("2026-12").length);
    expect(collectionLine(owned)).toBe("Full collection. Dash has it all.");
    expect(repeats).toBeGreaterThan(0);
  });
  it("only puts a drop in boxes from its month", () => {
    expect(rewardsFor("2026-11").some((r) => r.drop)).toBe(false);
    expect(rewardsFor("2026-12").length).toBe(DASH_REWARDS.length);
    const beanie = DASH_REWARDS.find((r) => r.id === "beanie")!;
    expect(isNewThisMonth(beanie, "2026-12")).toBe(true);
    expect(isNewThisMonth(beanie, "2027-01")).toBe(false);
    for (let s = 0; s < 50; s++) expect(openDashBox(`n${s}`, [], 0, "2026-11").drop).toBeUndefined();
  });
  it("writes team posts without numbers", () => {
    expect(boxDraft(DASH_REWARDS.find((r) => r.id === "cape")!, "Kamal Amroche")).toEqual({ kind: "milestone", title: "Found the champion cape for Dash", detail: "Epic · from Kamal's daily quest" });
    expect(raceDraft("Most sessions this month").title).toBe("Crossed the line: Most sessions this month");
  });
  it("makes every fifth box rare or better", () => {
    for (let s = 0; s < 40; s++) expect(openDashBox(`s${s}`, [], PITY_EVERY - 1).rarity).not.toBe("common");
  });
  it("hands out roughly the right odds", () => {
    const n = 2000;
    let common = 0;
    for (let s = 0; s < n; s++) if (openDashBox(`seed-${s}`, [], 0).rarity === "common") common++;
    expect(common / n).toBeGreaterThan(0.6);
    expect(common / n).toBeLessThan(0.8);
  });
  it("lists unlocked moves as clips", () => {
    expect(unlockedMoves(["chase", "cape", "moonwalk"])).toEqual(["chase", "moonwalk"]);
    expect(collectionLine(["band"])).toBe(`1 of ${DASH_REWARDS.length} found`);
    expect(collectionLine(["band"], "2026-11")).toBe("1 of 9 found");
  });
});

describe("dashRace", () => {
  it("moves Dash along the track", () => {
    expect(dashRace(0, 12)).toMatchObject({ pct: 0, clip: "stretch", finished: false });
    expect(dashRace(3, 12, 6)).toMatchObject({ pct: 0.25, leader: 0.5, clip: "walk" });
    expect(dashRace(7, 12).clip).toBe("run");
    expect(dashRace(12, 12)).toMatchObject({ pct: 1, finished: true, clip: "cheer", leader: null });
    expect(dashRace(5, 12, 4).leader).toBeNull();
  });
});
