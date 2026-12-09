import { describe, expect, it } from "vitest";
import { dashFood, dashFrequency, dashReminder, dashPeek, dashBedClip, dashBody, dashBodyLine, dashClip, dashLine, dashLooks, dashMood, dashNextBody, dashShareLine, dashStepsClip, dashWin, dashWornLook } from "./dash";
import type { Ring } from "./rings";

const r = (key: Ring["key"], value: number, detail = ""): Ring => ({ key, label: key, value, closed: value >= 0.999, detail });
const day = (train: number, move: number, fuel: number) => [r("train", train), r("move", move, "4,000 of 8,000 steps"), r("fuel", fuel, "1 of 2.5 L")];

describe("Dash's body follows the streak", () => {
  it("starts soft, gets fit at 3 days and ripped at 10", () => {
    expect(dashBody(0)).toBe("soft");
    expect(dashBody(2)).toBe("soft");
    expect(dashBody(3)).toBe("fit");
    expect(dashBody(9)).toBe("fit");
    expect(dashBody(10)).toBe("ripped");
    expect(dashBody(NaN)).toBe("soft");
  });
  it("says how far the next body is", () => {
    expect(dashNextBody(1)).toEqual({ body: "fit", days: 2 });
    expect(dashNextBody(4)).toEqual({ body: "ripped", days: 6 });
    expect(dashNextBody(12)).toBeNull();
    expect(dashBodyLine(9)).toBe("9-day streak. Dash is getting strong. 1 more day and she's ripped.");
    expect(dashBodyLine(0)).toContain("No streak yet");
  });
});

describe("Dash only moves when the client does", () => {
  it("stands still with nothing done, rests late", () => {
    expect(dashMood(day(0, 0, 0), 9)).toBe("idle");
    expect(dashMood(day(0, 0, 0), 22)).toBe("rest");
    expect(dashMood(day(0, 0, 0), 15)).toBe("bored");
  });
  it("drinks, walks, runs, flexes and cheers", () => {
    expect(dashMood(day(0, 0, 0.4), 9)).toBe("drink");
    expect(dashMood(day(0, 0.2, 0.4), 9)).toBe("walk");
    expect(dashMood(day(0, 0.6, 0), 9)).toBe("run");
    expect(dashMood(day(1, 0.6, 0.2), 9)).toBe("flex");
    expect(dashMood(day(1, 1, 1), 9)).toBe("cheer");
  });
  it("shows her body only when standing still", () => {
    expect(dashClip("idle", "soft")).toBe("idle-soft");
    expect(dashClip("cheer", "fit")).toBe("dance");
    expect(dashClip("run", "soft")).toBe("run");
  });
  it("writes the line from the ring details", () => {
    expect(dashLine("run", day(0, 0.6, 0))).toBe("Dash is flying with you. Move: 4,000 of 8,000 steps.");
    expect(dashShareLine("flex", "Lower A")).toBe("Dash and I smashed Lower A today.");
  });
});

describe("the Dash collection", () => {
  it("unlocks one look per Laurel rank", () => {
    const looks = dashLooks(44);
    expect(looks.map((l) => l.id)).toEqual(["rookie", "bronze", "silver", "gold", "marble", "olympian"]);
    expect(looks.filter((l) => l.unlocked).map((l) => l.id)).toEqual(["rookie", "bronze", "silver"]);
    expect(looks[3]!.status).toBe("6 more workouts");
  });
  it("wears the picked look only once it is earned", () => {
    expect(dashWornLook(44, null)).toBe("silver");
    expect(dashWornLook(44, "bronze")).toBe("bronze");
    expect(dashWornLook(44, "olympian")).toBe("silver");
  });
});

describe("Dash on the walk and bedtime habits", () => {
  it("walks, runs from half way and flexes when the steps are done", () => {
    expect(dashStepsClip(0, false)).toBe("idle-fit");
    expect(dashStepsClip(0.2, false)).toBe("walk");
    expect(dashStepsClip(0.5, false)).toBe("run");
    expect(dashStepsClip(1.2, false)).toBe("flex");
    expect(dashStepsClip(0.1, true)).toBe("flex");
  });
  it("is sleepy until bedtime is ticked, then asleep", () => {
    expect(dashBedClip(false)).toBe("sleepy");
    expect(dashBedClip(true)).toBe("sleep");
  });
});

describe("Dash's live wins", () => {
  it("has a clip and a line for each win", () => {
    expect(dashWin("habit").clip).toBe("flex");
    expect(dashWin("habits-all").clip).toBe("cheer");
    expect(dashWin("checkin", "Kamal").line).toBe("Check-in sent. Kamal will see it.");
    expect(dashWin("rank", "Bronze").line).toContain("Bronze Dash unlocked");
    expect(dashWin("meal").clip).toBe("meal");
    expect(dashWin("supplements").line).toContain("supplement");
    expect(dashWin("protein").clip).toBe("flex");
    expect(dashWin("on-target").clip).toBe("cheer");
  });
});

describe("dashFood", () => {
  const t = { kcal: 2000, proteinG: 120 };
  it("waits, eats, flexes, cheers and calms down", () => {
    expect(dashFood({ kcal: 0, proteinG: 0 }, t, 0, "soft").clip).toBe("idle-soft");
    expect(dashFood({ kcal: 600, proteinG: 40 }, t, 2).clip).toBe("meal");
    expect(dashFood({ kcal: 600, proteinG: 40 }, t, 2).line).toContain("80 g of protein");
    expect(dashFood({ kcal: 1500, proteinG: 125 }, t, 5).clip).toBe("flex");
    expect(dashFood({ kcal: 1900, proteinG: 100 }, t, 6).clip).toBe("cheer");
    expect(dashFood({ kcal: 2300, proteinG: 130 }, t, 7).clip).toBe("idle-fit");
    expect(dashFood({ kcal: 500, proteinG: 30 }, null, 1).clip).toBe("meal");
  });
});

describe("Dash and training frequency", () => {
  // Wednesday 9 Dec 2026; the coach plans Monday, Wednesday and Friday.
  const plan = [0, 2, 4];
  const f = (trainedDays: string[], today = "2026-12-09", hour = 10, since?: string) => dashFrequency({ today, trainedDays, plannedDays: plan, hour, since });
  it("stays quiet when the client is on track", () => {
    expect(f(["2026-12-07"])).toBeNull();
    expect(f(["2026-12-07", "2026-12-09"])).toBeNull();
  });
  it("holds up the stopwatch late on a planned day", () => {
    expect(f(["2026-12-07"], "2026-12-09", 17)?.kind).toBe("nudge");
    expect(f(["2026-12-07"], "2026-12-09", 17)?.clip).toBe("knock");
  });
  it("hides her head after one missed session, and says today brings her out", () => {
    const d = f(["2026-12-04"]);
    expect(d?.kind).toBe("hide");
    expect(d?.clip).toBe("hide");
    expect(d?.missed).toBe(1);
    expect(d?.line).toContain("Today's session");
    expect(d?.intro).toBe("dive");
  });
  it("counts several missed sessions and a whole week off", () => {
    expect(f(["2026-11-30"])?.missed).toBe(3);
    expect(f(["2026-11-30"])?.clip).toBe("faint");
    expect(f([])?.line).toContain("A week without training");
    expect(f([])?.clip).toBe("knock");
  });
  it("welcomes the client back after a gap", () => {
    expect(f(["2026-12-04", "2026-12-09"])?.kind).toBe("welcome");
    expect(f(["2026-12-04", "2026-12-09"])?.intro).toBe("zoom");
    expect(f(["2026-11-30", "2026-12-09"])?.kind).toBe("welcome");
  });
  it("is sad at the end of a short week, and not after a full one", () => {
    const s = f(["2026-12-07", "2026-12-09"], "2026-12-13");
    expect(s?.kind).toBe("sad");
    expect(s?.clip).toBe("noodle");
    expect(s?.line).toContain("2 of 3");
    expect(f(["2026-12-07", "2026-12-09", "2026-12-11"], "2026-12-13")).toBeNull();
  });
  it("comes knocking after 5 days of rest, even with nothing planned missed", () => {
    const d = dashFrequency({ today: "2026-12-09", trainedDays: ["2026-12-03"], plannedDays: [2], hour: 10 });
    expect(d?.clip).toBe("knock");
    expect(d?.line).toContain("5 days");
  });
  it("never counts days before the client joined, or with no plan", () => {
    expect(f([], "2026-12-09", 10, "2026-12-08")).toBeNull();
    expect(dashFrequency({ today: "2026-12-09", trainedDays: [], plannedDays: [], hour: 10 })).toBeNull();
  });
});

describe("Dash on every page", () => {
  it("fits the page", () => {
    expect(dashPeek("train", { hour: 9, plannedToday: true, coach: "Kamal Amroche" }).line).toContain("Kamal");
    expect(dashPeek("train", { hour: 9, trainedToday: true }).clip).toBe("flex");
    expect(dashPeek("train", { hour: 9 }).clip).toBe("rest");
    expect(dashPeek("train", { hour: 17, plannedToday: true }).clip).toBe("nudge");
    expect(dashPeek("progress", { hour: 9 }).clip).toBe("think");
    expect(dashPeek("messages", { hour: 9, unread: 2 }).line).toContain("written");
    expect(dashPeek("more", { hour: 22 }).clip).toBe("sleepy");
  });
});

describe("Dash's reminders", () => {
  it("reminds about bedtime in the last 45 minutes, with bedtime supplements", () => {
    expect(dashReminder({ hour: 21, minute: 50, bedtime: 270 })?.clip).toBe("sleepy");
    expect(dashReminder({ hour: 21, minute: 50, bedtime: 270, supplements: [{ name: "Magnesium", when: "bed", taken: false }] })?.line).toContain("Magnesium");
    expect(dashReminder({ hour: 20, minute: 0, bedtime: 270 })).toBeNull();
  });
  it("reminds about untaken supplements in their window only", () => {
    const s = [{ name: "Creatine", when: "breakfast", taken: false }, { name: "Omega-3", when: "evening", taken: true }];
    expect(dashReminder({ hour: 9, supplements: s })?.key).toBe("supp-am");
    expect(dashReminder({ hour: 19, supplements: s })).toBeNull();
    expect(dashReminder({ hour: 13, supplements: s })).toBeNull();
  });
  it("nudges water when well behind the day's pace", () => {
    expect(dashReminder({ hour: 14, water: { ml: 500, goal: 2500 } })?.clip).toBe("thirsty");
    expect(dashReminder({ hour: 14, water: { ml: 1200, goal: 2500 } })).toBeNull();
    expect(dashReminder({ hour: 8, water: { ml: 0, goal: 2500 } })).toBeNull();
  });
});
