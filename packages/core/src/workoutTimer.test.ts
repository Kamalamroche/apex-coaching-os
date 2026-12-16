import { describe, expect, it } from "vitest";
import { liveView, pauseLive, startLive } from "./liveSession";
import { DEFAULT_SETUP, GET_READY, addTime, cleanSetup, parseTimerCommand, statusLine, timerClock, timerCue, timerPlan, timerSummary, type Heard } from "./workoutTimer";

describe("timer plans", () => {
  it("builds intervals with a get ready and no rest after the last round", () => {
    const p = timerPlan(DEFAULT_SETUP.intervals);
    expect(p.blocks[0]).toEqual({ name: "Get ready", seconds: GET_READY, kind: "rest" });
    expect(p.blocks.filter((b) => b.kind === "work")).toHaveLength(8);
    expect(p.blocks.at(-1)!.kind).toBe("work");
    expect(timerSummary(DEFAULT_SETUP.intervals)).toBe("8 rounds · 7:40 in all");
  });
  it("Tabata is always 8 × 20/10", () => {
    const p = timerPlan({ ...DEFAULT_SETUP.tabata, work: 99, rounds: 2 });
    expect(p.blocks.filter((b) => b.kind === "work").every((b) => b.seconds === 20)).toBe(true);
    expect(p.blocks.filter((b) => b.kind === "work")).toHaveLength(8);
  });
  it("EMOM has one block per minute, or per chosen gap", () => {
    expect(timerPlan(DEFAULT_SETUP.emom).blocks.slice(1).map((b) => b.name).slice(0, 2)).toEqual(["Minute 1", "Minute 2"]);
    const p = timerPlan({ ...DEFAULT_SETUP.emom, every: 90, rounds: 6 });
    expect(p.title).toBe("Every 1:30 × 6");
    expect(p.blocks[1]!.seconds).toBe(90);
  });
  it("AMRAP and For time are one long block", () => {
    expect(timerPlan(DEFAULT_SETUP.amrap).blocks[1]!.seconds).toBe(12 * 60);
    expect(timerSummary(DEFAULT_SETUP.fortime)).toBe("20:00 on the clock");
  });
  it("keeps numbers sensible", () => {
    expect(cleanSetup({ kind: "intervals", work: 1, rest: -4, rounds: 500, minutes: 0, every: 2 })).toEqual({ kind: "intervals", work: 5, rest: 0, rounds: 60, minutes: 1, every: 15 });
  });
});

describe("timer clock", () => {
  it("counts up on For time and down otherwise", () => {
    const s = DEFAULT_SETUP.fortime;
    const st = startLive(timerPlan(s), "", 0);
    const v = liveView(st, (GET_READY + 75) * 1000);
    expect(timerClock(s, v)).toBe("1:15");
    const a = DEFAULT_SETUP.amrap;
    expect(timerClock(a, liveView(startLive(timerPlan(a), "", 0), (GET_READY + 60) * 1000))).toBe("11:00");
  });
  it("adds time to the running block, never below a second", () => {
    const st = startLive(timerPlan(DEFAULT_SETUP.intervals), "", 0);
    expect(liveView(addTime(st, 1000, 30), 1000).left).toBe(39);
    expect(liveView(addTime(st, 1000, -60), 1000).left).toBe(1);
    const p = pauseLive(st, 2000);
    expect(addTime(p, 2000, 30).leftMs).toBe(38000);
  });
});

describe("the timer voice", () => {
  const s = DEFAULT_SETUP.intervals;
  const plan = timerPlan(s);
  const st = startLive(plan, "", 0);
  /** Every line said from the start up to `untilS`, ticking each quarter second like the app. */
  const said = (untilS: number) => {
    let last: Heard | null = null;
    const out: string[] = [];
    for (let ms = 0; ms <= untilS * 1000; ms += 250) {
      const v = liveView(st, ms);
      const line = timerCue(s, plan, v, last);
      if (line) out.push(line);
      last = { index: v.index, left: v.left };
    }
    return out;
  };
  it("announces the start, round, halfway, 10 seconds and the count", () => {
    expect(said(GET_READY + 40)).toEqual([
      "Intervals 40 / 20. Get ready. 10 seconds.", "3", "2", "1",
      "Round 1 of 8. Go.", "Halfway.", "10 seconds.", "3", "2", "1",
      "Rest. 20 seconds. Round 2 next.",
    ]);
  });
  it("says the last round and time at the end", () => {
    const all = said(GET_READY + 8 * 40 + 7 * 20 + 1);
    expect(all).toContain("Last round. Go.");
    expect(all.at(-1)).toBe("Time. Great work.");
  });
  it("gives the status when asked", () => {
    expect(statusLine(s, plan, liveView(st, (GET_READY + 15) * 1000))).toBe("Round 1 of 8. 25 seconds left.");
    const f = DEFAULT_SETUP.fortime;
    expect(statusLine(f, timerPlan(f), liveView(startLive(timerPlan(f), "", 0), (GET_READY + 90) * 1000))).toBe("1 minute 30 gone.");
  });
});

describe("spoken timer commands", () => {
  it("understands the main phrases", () => {
    expect(parseTimerCommand("Pause")).toEqual({ kind: "pause" });
    expect(parseTimerCommand("carry on")).toEqual({ kind: "resume" });
    expect(parseTimerCommand("add thirty seconds")).toEqual({ kind: "add", seconds: 30 });
    expect(parseTimerCommand("two more minutes")).toEqual({ kind: "add", seconds: 120 });
    expect(parseTimerCommand("next")).toEqual({ kind: "next" });
    expect(parseTimerCommand("next round")).toEqual({ kind: "next" });
    expect(parseTimerCommand("where am I")).toEqual({ kind: "status" });
    expect(parseTimerCommand("start again")).toEqual({ kind: "reset" });
    expect(parseTimerCommand("stop the timer")).toEqual({ kind: "finish" });
    expect(parseTimerCommand("let's go")).toEqual({ kind: "start" });
    expect(parseTimerCommand("stop listening")).toEqual({ kind: "stopListening" });
    expect(parseTimerCommand("round done")).toEqual({ kind: "tally" });
    expect(parseTimerCommand("what round am I on")).toEqual({ kind: "status" });
  });
  it("ignores chatter", () => {
    expect(parseTimerCommand("nice trainers mate")).toBeNull();
  });
});
