import { describe, expect, it } from "vitest";
import { inviteMessage, inviteShareLinks, waPhone } from "./inviteShare";

const link = "https://apex.example/client/?invite=abc";

describe("invite sharing", () => {
  it("writes a short, personal message with the link", () => {
    const m = inviteMessage({ link, coachName: "Kamal Amroche", firstName: "Priya Sharma" });
    expect(m.startsWith("Hi Priya, it's Kamal!")).toBe(true);
    expect(m).toContain(link);
    expect(inviteMessage({ link }).startsWith("Hi! Here's your link")).toBe(true);
  });
  it("turns UK numbers into WhatsApp numbers", () => {
    expect(waPhone("07700 900123")).toBe("447700900123");
    expect(waPhone("+44 7700 900123")).toBe("447700900123");
    expect(waPhone("0033 6 12 34 56 78")).toBe("33612345678");
    expect(waPhone("")).toBe("");
  });
  it("fills WhatsApp, text and email with the message", () => {
    const l = inviteShareLinks("Hi & welcome", { phone: "07700 900123", email: "p@x.com" });
    expect(l.whatsapp).toBe("https://wa.me/447700900123?text=Hi%20%26%20welcome");
    expect(l.sms).toBe("sms:07700900123?&body=Hi%20%26%20welcome");
    expect(l.email).toBe("mailto:p%40x.com?subject=Your%20APEX%20training%20app&body=Hi%20%26%20welcome");
    expect(inviteShareLinks("x").whatsapp).toBe("https://wa.me/?text=x");
  });
});
