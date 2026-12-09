import { describe, expect, it } from "vitest";
import { FIRST_WINS_DONE, dashChatter, dashGreeting, dashPoke, dayPart, firstWins } from "./dashMoments";

describe("dash moments", () => {
  it("splits the day", () => {
    expect([4, 5, 11, 12, 16, 17, 21, 22].map(dayPart)).toEqual(["night", "morning", "morning", "afternoon", "afternoon", "evening", "evening", "night"]);
  });
  it("waves in the morning, by first name", () => {
    const g = dashGreeting(8, "Priya Sharma");
    expect(g.clip).toBe("wave");
    expect(g.line).toBe("Morning, Priya! Dash is up and ready.");
    expect(dashGreeting(23).clip).toBe("sleepy");
    expect(dashGreeting(14, "").line.startsWith("Afternoon.")).toBe(true);
  });
  it("only talks about what it knows", () => {
    expect(dashChatter({ hour: 10 })).toEqual([]);
    const lines = dashChatter({ hour: 18, plannedToday: true, week: { done: 2, planned: 4 }, water: { ml: 400, goal: 2500 }, habits: { done: 1, due: 3 }, streakDays: 4, coach: "Kamal Amroche" });
    expect(lines[0]).toBe("Kamal's session is still waiting. Dash is warming up.");
    expect(lines).toContain("2 of 4 sessions this week. 2 to go.");
    expect(lines).toContain("Dash is thirsty. 16% of your water so far.");
    expect(lines).toContain("4 days in a row. Dash is getting stronger with you.");
  });
  it("celebrates a full water goal and a full week", () => {
    const lines = dashChatter({ hour: 12, trainedToday: true, week: { done: 3, planned: 3 }, water: { ml: 2600, goal: 2500 } });
    expect(lines).toEqual(["Session done today. Dash saw every rep.", "Every session this week done. 3 of 3.", "Water goal done. Dash is full to the neck."]);
  });
  it("cycles reactions on tap", () => {
    expect([0, 1, 5, -1].map(dashPoke)).toEqual(["flex", "cheer", "flex", "wave"]);
  });
  it("has three first wins naming the coach", () => {
    const w = firstWins("Kamal Amroche");
    expect(w.map((x) => x.id)).toEqual(["water", "ready", "five"]);
    expect(w[1]!.label).toBe("I'm ready for Kamal's plan");
    expect(FIRST_WINS_DONE.title).toBe("Day 1 started");
  });
});
