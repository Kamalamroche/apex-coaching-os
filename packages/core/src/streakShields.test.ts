import { describe, expect, it } from "vitest";
import { nextSession, shieldStreak, whenLabelFor } from "./streakShields";

const days = (s: string) => [...s].map((c) => c === "x");

describe("shieldStreak", () => {
  it("counts a plain run, and today open doesn't break it", () => {
    expect(shieldStreak(days("xxx.")).days).toBe(3);
    expect(shieldStreak(days("xxxx")).days).toBe(4);
  });
  it("earns a shield every 7 days and spends it on a missed day", () => {
    const s = shieldStreak(days("xxxxxxx.xx"));
    expect(s.days).toBe(9);
    expect(s.shields).toBe(0);
    expect(s.saved).toEqual([7]);
  });
  it("breaks the run with no shield left", () => {
    expect(shieldStreak(days("xxx.xx")).days).toBe(2);
    expect(shieldStreak(days("xxxxxxx..xx")).days).toBe(2);
  });
  it("holds at most two shields", () => {
    expect(shieldStreak(days("x".repeat(28))).shields).toBe(2);
  });
  it("flags a run at risk when today is open and no shield", () => {
    expect(shieldStreak(days("xxx.")).atRisk).toBe(true);
    expect(shieldStreak(days("xxxxxxx.")).atRisk).toBe(false);
    expect(shieldStreak(days("....")).atRisk).toBe(false);
  });
});

describe("nextSession", () => {
  const plan = [
    { dayIndex: 0, week: 1, name: "Lower A", minutes: 50 },
    { dayIndex: 3, week: 1, name: "Upper A", minutes: 45 },
    { dayIndex: 0, week: 2, name: "Lower B", minutes: 50 },
  ];
  it("finds later this week", () => {
    expect(nextSession(plan, 1, 1)).toMatchObject({ name: "Upper A", inDays: 2 });
  });
  it("rolls into next week, then back to week 1", () => {
    expect(nextSession(plan, 4, 1)).toMatchObject({ name: "Lower B", inDays: 3 });
    expect(nextSession(plan, 4, 2)).toMatchObject({ name: "Lower A", inDays: 3 });
  });
  it("is null with no plan", () => {
    expect(nextSession([], 0, 1)).toBeNull();
  });
  it("labels the day", () => {
    expect(whenLabelFor(1, 2)).toBe("Tomorrow");
    expect(whenLabelFor(3, 3)).toBe("Thursday");
    expect(whenLabelFor(7, 0)).toBe("Next Monday");
  });
});
