import { describe, expect, it } from "vitest";
import { agreementsSummary } from "./agreements";
import { rosterSummary } from "./health";
import { classesSummary } from "./classes";

describe("classesSummary", () => {
  it("counts classes coming up, places taken and people waiting, leaving cancelled classes out", () => {
    expect(classesSummary([
      { booked: 8, waiting: 2, cancelled: false },
      { booked: 3, waiting: 0, cancelled: false },
      { booked: 5, waiting: 4, cancelled: true },
    ])).toEqual({ upcoming: 2, booked: 11, waiting: 2 });
  });
  it("is all zeros with no classes", () => expect(classesSummary([])).toEqual({ upcoming: 0, booked: 0, waiting: 0 }));
});

describe("agreementsSummary", () => {
  const a = (id: string, version: number, active = true) => ({ id, title: id, body: "x", required: true, version, active, updatedAt: "2026-12-01" });
  const sig = (agreementId: string, clientId: string, version: number) => ({ id: `${agreementId}${clientId}${version}`, agreementId, clientId, version, title: "", body: "", typedName: "", signedAt: "2026-12-02" });
  const clients = [{ id: "1", name: "Ana" }, { id: "2", name: "Ben" }];
  it("counts live agreements, signatures on the current version and who still has to sign", () => {
    expect(agreementsSummary([a("waiver", 2), a("terms", 1), a("old", 1, false)], [sig("waiver", "1", 2), sig("waiver", "2", 1), sig("terms", "1", 1), sig("terms", "2", 1)], clients))
      .toEqual({ live: 2, signed: 3, waiting: 1 });
  });
});

describe("rosterSummary", () => {
  const h = (score: number | null, band: "new" | "good" | "watch" | "low") => ({ health: { score, band, parts: [], reasons: [] } });
  it("counts who needs you, averages scored clients and adds the fees", () => {
    expect(rosterSummary([h(80, "good"), h(30, "low"), h(null, "new")], [15000, 9900])).toEqual({ needYou: 1, avg: 55, monthPence: 24900 });
  });
  it("waits for health before counting", () => expect(rosterSummary(null, [])).toEqual({ needYou: null, avg: null, monthPence: 0 }));
});
