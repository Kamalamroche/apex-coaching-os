import { describe, expect, it } from "vitest";
import { adherenceStatus, changeStatus, countStatus, rateStatus, weekMarks } from "./metricStatus";

describe("metric status", () => {
  it("reads days out of a week", () => {
    expect(countStatus(5, 7)).toEqual({ tone: "good", label: "On track" });
    expect(countStatus(3, 7)).toEqual({ tone: "mixed", label: "Mixed" });
    expect(countStatus(0, 7)).toEqual({ tone: "behind", label: "Behind" });
    expect(countStatus(0, 0).tone).toBe("neutral");
  });
  it("reads a rate", () => {
    expect(rateStatus(44).label).toBe("Good");
    expect(rateStatus(25).label).toBe("Fair");
    expect(rateStatus(5).label).toBe("Low");
  });
  it("turns days into marks", () => {
    expect(weekMarks([{ hit: true }, { hit: false }])).toEqual([true, false]);
  });
  it("reads training adherence", () => {
    expect(adherenceStatus(94).label).toBe("On track");
    expect(adherenceStatus(65).label).toBe("Mixed");
    expect(adherenceStatus(42).label).toBe("Behind");
  });
  it("reads a change", () => {
    expect(changeStatus(120).label).toBe("Up");
    expect(changeStatus(-2).label).toBe("Down");
    expect(changeStatus(0).label).toBe("Same");
  });
});
