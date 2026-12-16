import { describe, expect, it } from "vitest";
import { addFix, averagePace, currentPace, finishRecording, parseRecordCommand, pauseRecording, recordStatusLine, resumeRecording, splitLine, startRecording, type GpsFix, type Recording } from "./gpsRecord";

/** About 1 m of latitude in degrees. */
const M = 1 / 111195;

/** A straight run north at `speed` m/s, one fix a second. */
function run(r: Recording, from: { t: number; lat: number }, seconds: number, speed: number, acc = 5): Recording {
  let x = r;
  for (let i = 1; i <= seconds; i++) x = addFix(x, { t: from.t + i * 1000, lat: from.lat + i * speed * M, lon: -0.1, acc });
  return x;
}

describe("recording with GPS", () => {
  const t0 = 1_700_000_000_000;
  const begin = () => addFix(startRecording("run", "km", t0), { t: t0, lat: 51.5, lon: -0.1, acc: 5 });

  it("adds up distance and moving time", () => {
    const r = run(begin(), { t: t0, lat: 51.5 }, 300, 3.5);
    expect(r.metres).toBeGreaterThan(1040);
    expect(r.metres).toBeLessThan(1060);
    expect(Math.round(r.movingMs / 1000)).toBe(300);
    expect(r.marks).toHaveLength(1);
    expect(r.marks[0]).toBeGreaterThanOrEqual(285);
    expect(r.marks[0]).toBeLessThanOrEqual(287);
    expect(currentPace(r)).toBe("4:46 /km");
    expect(averagePace(r)).toBe("4:46 /km");
  });

  it("leaves out poor fixes and GPS jumps", () => {
    let r = begin();
    r = addFix(r, { t: t0 + 1000, lat: 51.5 + 3 * M, lon: -0.1, acc: 80 });
    expect(r.points).toHaveLength(1);
    expect(r.accuracy).toBe(80);
    r = addFix(r, { t: t0 + 2000, lat: 51.5 + 400 * M, lon: -0.1, acc: 5 });
    expect(r.metres).toBe(0);
  });

  it("ignores drift when standing and pauses itself", () => {
    let r = begin();
    for (let i = 1; i <= 12; i++) r = addFix(r, { t: t0 + i * 1000, lat: 51.5 + (i % 2) * 2 * M, lon: -0.1, acc: 6 });
    expect(r.metres).toBe(0);
    expect(r.autoPaused).toBe(true);
    // Sets off again: counts at once.
    r = run(r, { t: t0 + 12000, lat: 51.5 }, 5, 3);
    expect(r.autoPaused).toBe(false);
    expect(r.metres).toBeGreaterThan(9);
  });

  it("adds no distance across a pause", () => {
    let r = run(begin(), { t: t0, lat: 51.5 }, 60, 3);
    const before = r.metres;
    r = pauseRecording(r);
    r = addFix(r, { t: t0 + 120_000, lat: 51.5 + 500 * M, lon: -0.1, acc: 5 });
    r = resumeRecording(r, t0 + 120_000);
    r = addFix(r, { t: t0 + 120_000, lat: 51.5 + 500 * M, lon: -0.1, acc: 5 });
    expect(r.metres).toBe(before);
    r = run(r, { t: t0 + 120_000, lat: 51.5 + 500 * M }, 10, 3);
    expect(r.metres - before).toBeGreaterThan(25);
    expect(Math.round(r.movingMs / 1000)).toBe(70);
  });

  it("turns into an activity marked as recorded on the phone", () => {
    const r = run(begin(), { t: t0, lat: 51.5 }, 600, 3.5);
    const a = finishRecording(r, "abc")!;
    expect(a.sport).toBe("run");
    expect(a.source).toBe("file");
    expect(a.detail?.recordedOn).toBe("phone");
    expect(a.movingSeconds).toBe(600);
    expect(a.metres).toBe(Math.round(r.metres));
    expect(a.detail?.route!.length).toBeGreaterThan(10);
    expect(a.detail?.splits).toHaveLength(3);
    expect(finishRecording(begin(), "x")).toBeNull();
  });

  it("speaks splits and status", () => {
    const r = run(begin(), { t: t0, lat: 51.5 }, 600, 3.5);
    expect(splitLine(r)).toMatch(/^2 kilometres\. \d+ minutes \d+\. Last kilometre 4 minutes 4\d\.$/);
    expect(recordStatusLine(r)).toMatch(/^2\.\d kilometres in 10 minutes\. Pace 4 minutes 4\d per kilometre\.$/);
    const ride: Recording = run(addFix(startRecording("ride", "km", t0), { t: t0, lat: 51.5, lon: -0.1 } as GpsFix), { t: t0, lat: 51.5 }, 900, 8);
    expect(splitLine(ride)).toMatch(/^5 kilometres\. 10 minutes \d+\. Last 5 at 28\.8 kilometres an hour\.$/);
  });

  it("understands spoken commands", () => {
    expect(parseRecordCommand("pause")).toEqual({ kind: "pause" });
    expect(parseRecordCommand("keep going")).toEqual({ kind: "resume" });
    expect(parseRecordCommand("how far have I gone")).toEqual({ kind: "status" });
    expect(parseRecordCommand("finish the run")).toEqual({ kind: "finish" });
    expect(parseRecordCommand("lovely day")).toBeNull();
  });
});
