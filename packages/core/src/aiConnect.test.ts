import { describe, expect, it } from "vitest";
import { aiKeyHint, aiKeyStatus, connectorUrl, hashAiKey, isAiKey, makeAiKey, maskConnectorUrl } from "./aiConnect";

describe("AI connector keys", () => {
  it("makes well-formed, different keys", () => {
    const a = makeAiKey();
    const b = makeAiKey();
    expect(isAiKey(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(aiKeyHint(a)).toBe(a.slice(-4));
  });

  it("hashes to the hex SHA-256 the server compares", async () => {
    expect(await hashAiKey("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("builds and masks the connector address", () => {
    const key = "apex_" + "a".repeat(36) + "WXYZ";
    const url = connectorUrl("https://p.supabase.co/", key);
    expect(url).toBe(`https://p.supabase.co/functions/v1/mcp/${key}`);
    expect(maskConnectorUrl(url)).toBe("https://p.supabase.co/functions/v1/mcp/apex_aa…WXYZ");
  });

  it("says when a key was last used", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const k = { id: "1", label: "Claude", hint: "WXYZ", createdAt: "2026-12-01T00:00:00Z", lastUsedAt: null, revokedAt: null };
    expect(aiKeyStatus(k, now)).toBe("Never used yet");
    expect(aiKeyStatus({ ...k, lastUsedAt: "2026-12-13T09:00:00Z" }, now)).toBe("Used 3 hours ago");
    expect(aiKeyStatus({ ...k, revokedAt: "2026-12-12T09:00:00Z" }, now)).toBe("Switched off 12 Dec");
  });
});

describe("AI programme drafts", () => {
  it("summarises a mixed draft", async () => {
    const { aiDraftSummary, SAMPLE_AI_DRAFT_BODY, parseProgramText } = await import("./index");
    expect(aiDraftSummary(SAMPLE_AI_DRAFT_BODY)).toBe("4 days a week · 11 exercises");
    const p = parseProgramText(SAMPLE_AI_DRAFT_BODY);
    expect(p.days).toHaveLength(4);
    expect(p.skipped).toEqual([]);
    expect(p.days.flatMap((d) => d.items).every((i) => i.match)).toBe(true);
  });
});
