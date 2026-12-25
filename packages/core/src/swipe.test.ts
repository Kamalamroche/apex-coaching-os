import { describe, expect, it } from "vitest";
import { swipeIntent, swipeRowOffset, swipeRowProgress } from "./swipe";

describe("swipeIntent", () => {
  it("reads clear swipes in all four directions", () => {
    expect(swipeIntent(-90, 6, 200)).toBe("left");
    expect(swipeIntent(90, -10, 200)).toBe("right");
    expect(swipeIntent(4, -120, 250)).toBe("up");
    expect(swipeIntent(-8, 100, 250)).toBe("down");
  });
  it("ignores taps and tiny moves", () => {
    expect(swipeIntent(0, 0, 80)).toBeNull();
    expect(swipeIntent(12, 3, 60)).toBeNull();
  });
  it("ignores diagonals, so scrolling never turns the page", () => {
    expect(swipeIntent(70, 60, 200)).toBeNull();
    expect(swipeIntent(-60, -80, 200)).toBeNull();
  });
  it("takes a short quick flick but not a short slow drag", () => {
    expect(swipeIntent(-40, 2, 60)).toBe("left");
    expect(swipeIntent(-40, 2, 600)).toBeNull();
  });
});

describe("swipe rows", () => {
  it("fires at 30% of the row, kept between 72 and 120 px", () => {
    expect(swipeRowProgress(50, 360)).toBeCloseTo(50 / 108);
    expect(swipeRowProgress(-108, 360)).toBe(1);
    expect(swipeRowProgress(72, 100)).toBe(1);
    expect(swipeRowProgress(119, 1000)).toBeLessThan(1);
  });
  it("slows down past the fire point and keeps the sign", () => {
    expect(swipeRowOffset(60, 360)).toBe(60);
    expect(swipeRowOffset(208, 360)).toBeCloseTo(108 + 100 * 0.35);
    expect(swipeRowOffset(-500, 360)).toBe(-216);
  });
});
