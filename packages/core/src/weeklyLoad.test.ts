import { describe, expect, it } from "vitest";
import { loadCopy, loadSpike, loadEntries, loadStatus, loadWeeks, loadMonday, sampleLoadEntries, type LoadEntry } from "./weeklyLoad";
import type { Activity } from "./activity";

const item = (at: string, load: number): LoadEntry => ({ id: at, at, name: "S", kind: "strength", minutes: load / 5, rpe: 5, load });
const NOW = new Date(2026, 11, 16, 12); // Wed 16 Dec 2026

describe("weekly load", () => {
  it("finds the Monday of a week", () => {
    expect(loadMonday(new Date(2026, 11, 20)).getDate()).toBe(14);
    expect(loadMonday(new Date(2026, 11, 14)).getDate()).toBe(14);
  });

  it("scores sessions as minutes × RPE, five when not given, and merges activities", () => {
    const a = { id: "r1", sport: "run", name: "Run", startedAt: "2026-12-15T07:00:00.000Z", metres: 5000, movingSeconds: 1800, elapsedSeconds: 1800, rpe: 6, source: "manual" } as Activity;
    const out = loadEntries([{ at: "2026-12-14T08:00:00.000Z", workoutName: "Lower", sets: 10, volumeKg: 1000, minutes: 40, bests: [] }, { at: "2026-12-16T08:00:00.000Z", workoutName: "Upper", sets: 10, volumeKg: 1000, minutes: 50, bests: [], rpe: 8 }], [a]);
    expect(out.map((i) => i.load)).toEqual([400, 180, 200]);
    expect(out[2]!.rpe).toBeNull();
  });

  it("buckets weeks Monday first and sets the range from the four weeks before", () => {
    const items = [
      item(new Date(2026, 10, 16, 8).toISOString(), 400), item(new Date(2026, 10, 23, 8).toISOString(), 400),
      item(new Date(2026, 10, 30, 8).toISOString(), 400), item(new Date(2026, 11, 7, 8).toISOString(), 400),
      item(new Date(2026, 11, 14, 8).toISOString(), 300), item(new Date(2026, 11, 16, 8).toISOString(), 400),
    ];
    const weeks = loadWeeks(items, 6, NOW);
    expect(weeks).toHaveLength(6);
    const last = weeks[5]!;
    expect(last.start).toBe("2026-12-14");
    expect(last.total).toBe(700);
    expect(last.days).toEqual([300, 0, 400, 0, 0, 0, 0]);
    expect(last.range).toEqual({ low: 320, high: 520, avg: 400 });
    expect(last.status).toBe("well");
    expect(last.vsAvg).toBe(75);
  });

  it("waits for two trained weeks before giving a range", () => {
    const weeks = loadWeeks([item(new Date(2026, 11, 7, 8).toISOString(), 300), item(new Date(2026, 11, 14, 8).toISOString(), 300)], 3, NOW);
    expect(weeks[2]!.status).toBe("building");
  });

  it("names each status", () => {
    const r = { low: 320, high: 520, avg: 400 };
    expect([0, 100, 400, 560, 700].map((t) => loadStatus(t, r))).toEqual(["none", "below", "in", "above", "well"]);
    expect(loadStatus(200, null)).toBe("building");
    const w = loadWeeks([], 1, NOW)[0]!;
    expect(loadCopy(w, true).title).toBe("No training yet");
    expect(loadCopy({ ...w, total: 700, status: "well", vsAvg: 75, range: r }, false, "Kamal").note).toContain("+75%");
    expect(loadCopy({ ...w, total: 700, status: "well", vsAvg: 75, range: r }, false, "Kamal", "Priya").note).toContain("Priya's last four weeks");
    expect(loadSpike([w, { ...w, status: "well" }])?.status).toBe("well");
    expect(loadSpike([{ ...w, status: "well" }, w, w])).toBeNull();
  });

  it("makes a demo history with ranges, an easy week and a spike", () => {
    const weeks = loadWeeks(sampleLoadEntries(NOW), 16, NOW);
    const s = new Set(weeks.map((w) => w.status));
    expect(s.has("in")).toBe(true);
    expect(s.has("below")).toBe(true);
    expect(s.has("well") || s.has("above")).toBe(true);
  });
});
