import { describe, expect, it } from "vitest";
import { BRAND_ACCENTS, accentStyle, brandInitials, brandProblem, emptyBrand, fitInside, logoPath, logoProblem, shownBrand } from "./brand";

describe("trainer brand", () => {
  it("checks the name and that a switched-on brand shows something", () => {
    expect(brandProblem(emptyBrand())).toBeNull();
    expect(brandProblem({ ...emptyBrand(), businessName: "x".repeat(41) })).toMatch(/40/);
    expect(brandProblem({ ...emptyBrand(), businessName: "K" })).toMatch(/2/);
    expect(brandProblem({ ...emptyBrand(), on: true })).toMatch(/name or a logo/);
    expect(brandProblem({ ...emptyBrand(), on: true, logoPath: "c/logo-1.png" })).toBeNull();
    expect(brandProblem({ ...emptyBrand(), accent: "pink" as never })).toMatch(/colours/);
  });
  it("accepts only small pictures in safe formats", () => {
    expect(logoProblem({ type: "image/svg+xml", size: 100 })).toMatch(/PNG/);
    expect(logoProblem({ type: "image/png", size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
    expect(logoProblem({ type: "image/webp", size: 2000 })).toBeNull();
  });
  it("scales logos down, never up", () => {
    expect(fitInside(2000, 1000)).toEqual({ w: 512, h: 256 });
    expect(fitInside(200, 100)).toEqual({ w: 200, h: 100 });
    expect(fitInside(0, 0)).toEqual({ w: 512, h: 512 });
    expect(logoPath("c1", 3)).toBe("c1/logo-3.png");
  });
  it("recolours only with token colours", () => {
    expect(accentStyle("apex")).toEqual({});
    for (const a of BRAND_ACCENTS.filter((x) => x.key !== "apex")) {
      const s = accentStyle(a.key);
      expect(s["--act"]).toMatch(/^var\(--/);
      expect(s["--act-soft"]).toMatch(/var\(--/);
      expect(s["--act-soft"]).not.toMatch(/#/);
    }
  });
  it("picks the trainer's brand, else the gym's", () => {
    const own = { ...emptyBrand(), businessName: "Kamal Strength", on: true, accent: "royal" as const, logo: null };
    const gym = { ...emptyBrand(), businessName: "Seafront Gym", on: true, logo: "https://x/logo.png" };
    expect(shownBrand(own, gym)).toEqual({ name: "Kamal Strength", logo: null, accent: "royal", fromGym: false });
    expect(shownBrand({ ...own, on: false }, gym)?.fromGym).toBe(true);
    expect(shownBrand(null, null)).toBeNull();
    expect(shownBrand({ ...own, businessName: " " }, null)).toBeNull();
  });
  it("makes initials", () => {
    expect(brandInitials("Kamal Strength Club")).toBe("KS");
    expect(brandInitials("Apex")).toBe("AP");
    expect(brandInitials("")).toBe("");
  });
});
