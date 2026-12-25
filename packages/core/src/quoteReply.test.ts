import { describe, expect, it } from "vitest";
import { quoteLine, readQuote, withQuote } from "./quoteReply";

describe("quote replies", () => {
  it("keeps short messages whole and on one line", () => {
    expect(quoteLine("Squat depth\nmuch better")).toBe("Squat depth much better");
  });
  it("cuts long messages on a word", () => {
    const q = quoteLine("Squat depth much better today. Keep the pause at the bottom on the last set please", 40);
    expect(q.endsWith("…")).toBe(true);
    expect(q.length).toBeLessThanOrEqual(41);
    expect(q).toBe("Squat depth much better today. Keep the…");
  });
  it("round-trips a reply", () => {
    const sent = withQuote("Add 2.5 kg next week", "  Will do!  ");
    expect(readQuote(sent)).toEqual({ quote: "Add 2.5 kg next week", body: "Will do!" });
  });
  it("leaves ordinary messages alone", () => {
    expect(readQuote("Hello")).toBeNull();
    expect(readQuote("↪ only a quote")).toBeNull();
  });
});
