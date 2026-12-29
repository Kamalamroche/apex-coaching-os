import { describe, expect, it } from "vitest";
import { sheetCloses, sheetOffset } from "./sheetDrag";

describe("sheet drag", () => {
  it("follows a pull down and resists a pull up", () => {
    expect(sheetOffset(60)).toBe(60);
    expect(sheetOffset(-60)).toBe(-10);
  });
  it("closes on a long pull or a flick", () => {
    expect(sheetCloses(200, 0, 600)).toBe(true);
    expect(sheetCloses(110, 0, 300)).toBe(true);
    expect(sheetCloses(50, 0.8, 600)).toBe(true);
  });
  it("stays open on a small or upward pull", () => {
    expect(sheetCloses(50, 0.1, 600)).toBe(false);
    expect(sheetCloses(20, 2, 600)).toBe(false);
    expect(sheetCloses(-100, 1, 600)).toBe(false);
  });
});
