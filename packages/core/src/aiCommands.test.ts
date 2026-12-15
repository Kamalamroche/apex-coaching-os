import { describe, expect, it } from "vitest";
import { AI_COMMANDS, fillAiCommand } from "./aiConnect";

describe("AI commands", () => {
  it("fills in a command and drops unused parts", () => {
    const review = AI_COMMANDS.find((c) => c.id === "weekly_review")!;
    expect(fillAiCommand(review, {})).toContain("the last 7 days for every active client:");
    expect(fillAiCommand(review, { client: "Priya" })).toContain("the last 7 days for Priya:");
    const change = AI_COMMANDS.find((c) => c.id === "change_programme")!;
    expect(fillAiCommand(change, { client: "Priya", change: "swap squats" })).toMatch(/^Read Priya's current programme.*Change only this: swap squats\./);
  });
});

describe("programme as text", () => {
  it("writes the APEX format and swaps one squat for the demo", async () => {
    const { programToText, sampleAiChange } = await import("./aiConnect");
    const p = { name: "Strength block", weeks: 1, days: [{ key: "d", dayIndex: 0, name: "Lower A", week: 1, ofWeeks: 1, minutes: 50, items: [
      { key: "a", group: "A", exerciseId: 1, sets: 4, reps: "5", kg: 70, rpe: 8, restSeconds: 150, lastTime: "" },
      { key: "b", group: "C", exerciseId: 2, sets: 3, reps: "10", kg: 20, rpe: 7, restSeconds: 75, lastTime: "" },
    ] }] };
    const name = (id: number) => (id === 1 ? "Trap Bar Deadlift" : "Goblet Squat");
    expect(programToText(p, name)).toBe("Strength block\nWeek 1\nMonday – Lower A\nA) Trap Bar Deadlift 4 x 5 @ 70kg RPE 8, rest 150s\nC) Goblet Squat 3 x 10 @ 20kg RPE 7, rest 75s");
    const c = sampleAiChange(p, name)!;
    expect(c.body.split("\n").at(-1)).toBe("C) Box squat 3 x 8 @ 12kg RPE 7, rest 75s");
    expect(c.note).toBe("Changes: Goblet Squat → box squat, 8 reps at 12 kg, while her knee settles. Everything else is the same.");
  });
});

describe("asking from APEX", () => {
  it("builds prefilled chat links and client asks", async () => {
    const { askAiUrl, clientAsks, briefAsks } = await import("./aiConnect");
    expect(askAiUrl("ChatGPT", "Who needs me today?")).toBe("https://chatgpt.com/?q=Who%20needs%20me%20today%3F");
    expect(askAiUrl("Claude", "a&b")).toBe("https://claude.ai/new?q=a%26b");
    const asks = clientAsks("Priya Sharma", "swap squats");
    expect(asks.map((a) => a.title)).toEqual(["How is Priya doing?", "Change Priya's workout", "Draft Priya's next block", "Reply to Priya's last check-in"]);
    expect(asks[1]!.text).toContain("Change only this: swap squats.");
    expect(briefAsks()[0]!.text).toMatch(/^Use APEX coach_today/);
  });
});
