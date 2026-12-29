import { describe, expect, it } from "vitest";
import { quickLogItems } from "./quickLog";

describe("quickLogItems", () => {
  it("lists everything when every switch is on, workout first", () => {
    const l = quickLogItems(() => true);
    expect(l[0]?.id).toBe("workout");
    expect(l.map((i) => i.id)).toContain("food");
    expect(l).toHaveLength(7);
  });
  it("hides items behind switches the coach turned off", () => {
    const l = quickLogItems((f) => f !== "nutrition" && f !== "habits").map((i) => i.id);
    expect(l).not.toContain("food");
    expect(l).not.toContain("water");
    expect(l).toContain("checkin");
  });
});
