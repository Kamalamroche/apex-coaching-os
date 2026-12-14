import { describe, expect, it } from "vitest";
import { chartDate, chartNumber, nearestIndex, niceTicks, rangeStart, trendStats, usefulRanges } from "./trendChart";

describe("progress chart maths", () => {
  it("picks round gridlines that cover the data", () => {
    expect(niceTicks(59, 64, 3)).toEqual([58, 60, 62, 64]);
    const t = niceTicks(29.2, 31.5, 3);
    expect(t[0]).toBeLessThanOrEqual(29.2);
    expect(t.at(-1)).toBeGreaterThanOrEqual(31.5);
    expect(niceTicks(70, 70).length).toBeGreaterThan(1);
  });
  it("finds best, average and whether the change is good", () => {
    const hr = trendStats([64, 62, 62, 60, 59], "down")!;
    expect(hr).toMatchObject({ first: 64, last: 59, change: -5, low: 59, high: 64, bestIndex: 4, good: true });
    expect(hr.avg).toBe(61.4);
    const lift = trendStats([100, 105, 103], "up")!;
    expect(lift.bestIndex).toBe(1);
    expect(lift.good).toBe(true);
    expect(trendStats([1, 2])!.good).toBeNull();
    expect(trendStats([])).toBeNull();
  });
  it("cuts a time window but keeps a line", () => {
    const dates = ["2026-06-01", "2026-09-01", "2026-11-20", "2026-12-01", "2026-12-10"];
    expect(rangeStart(dates, "1m")).toBe(2);
    expect(rangeStart(dates, "all")).toBe(0);
    expect(rangeStart(["2026-01-01", "2026-12-01"], "1m")).toBe(0);
    expect(usefulRanges(dates)).toEqual(["1m", "6m", "all"]);
    expect(usefulRanges(dates.slice(0, 3))).toEqual([]);
  });
  it("labels and picks points", () => {
    expect(chartDate("2026-11-03T10:00:00Z", new Date("2026-12-14"))).toBe("3 Nov");
    expect(chartDate("2025-11-03T10:00:00Z", new Date("2026-12-14"))).toBe("3 Nov 25");
    expect(nearestIndex(150, 300, 5)).toBe(2);
    expect(nearestIndex(-20, 300, 5)).toBe(0);
    expect(chartNumber(29.2000001)).toBe("29.2");
    expect(chartNumber(60)).toBe("60");
  });
});
