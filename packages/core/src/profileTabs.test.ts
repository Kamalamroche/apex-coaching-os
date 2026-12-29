import { describe, expect, it } from "vitest";
import { groupOfTab, groupProfileTabs, stepProfileTab } from "./profileTabs";

describe("profile tab groups", () => {
  it("groups the full live profile into five", () => {
    const g = groupProfileTabs(["Programme", "In person", "Health", "Report", "Check-ins", "Assessment", "Form checks", "Measures", "Goals", "Habits", "Tasks", "Nutrition", "Recovery", "About", "Notes"]);
    expect(g.map((x) => x.label)).toEqual(["Overview", "Training", "Check-ins", "Lifestyle", "About"]);
    expect(g.flatMap((x) => x.tabs)).toHaveLength(15);
    expect(groupOfTab(g, "Tasks")?.label).toBe("Lifestyle");
    expect(groupOfTab(g, "Nutrition")?.label).toBe("Lifestyle");
  });
  it("drops empty groups and keeps unknown tabs", () => {
    const g = groupProfileTabs(["Overview", "In person", "Programme", "Check-ins", "Notes", "Extra"]);
    expect(g.map((x) => x.label)).toEqual(["Overview", "Training", "Check-ins", "About", "Extra"]);
    expect(g[1]!.tabs).toEqual(["Programme", "In person"]);
  });
  it("steps through tabs in group order, stopping at the ends", () => {
    const tabs = ["Overview", "Notes", "Programme", "In person", "Check-ins"] as const;
    expect(stepProfileTab(tabs, "Overview", 1)).toBe("Programme");
    expect(stepProfileTab(tabs, "In person", 1)).toBe("Check-ins");
    expect(stepProfileTab(tabs, "Check-ins", 1)).toBe("Notes");
    expect(stepProfileTab(tabs, "Notes", 1)).toBeNull();
    expect(stepProfileTab(tabs, "Overview", -1)).toBeNull();
    expect(stepProfileTab(tabs, "Programme", -1)).toBe("Overview");
  });
});
