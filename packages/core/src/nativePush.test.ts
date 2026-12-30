import { describe, expect, it } from "vitest";
import { NATIVE_AUTH, NATIVE_P256DH, nativeEndpoint, nativeTarget, notificationPath, pushSupport, unblockHelp } from "./push";
import { adultCheckPassed, adultMetadata } from "./signIn";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile";
const base = { hasServiceWorker: false, hasPushManager: false, hasNotification: false, permission: null, userAgent: IPHONE, standalone: false, native: true } as const;

describe("native push in the store app", () => {
  it("is off without the plugin", () => expect(pushSupport({ ...base })).toBe("unsupported"));
  it("follows the phone's own permission", () => {
    expect(pushSupport({ ...base, nativePermission: "prompt" })).toBe("ask");
    expect(pushSupport({ ...base, nativePermission: "prompt-with-rationale" })).toBe("ask");
    expect(pushSupport({ ...base, nativePermission: "granted" })).toBe("granted");
    expect(pushSupport({ ...base, nativePermission: "denied" })).toBe("blocked");
  });
  it("never asks iPhone app users to add to Home Screen", () => expect(pushSupport({ ...base, nativePermission: "prompt" })).not.toBe("ios-install"));
  it("round-trips a device token through the stored endpoint", () => {
    const apns = "a".repeat(64);
    const fcm = "dXk3:APA91bH-abc_DEF.123" + "x".repeat(120);
    expect(nativeTarget(nativeEndpoint("ios", apns))).toEqual({ platform: "ios", token: apns });
    expect(nativeTarget(nativeEndpoint("android", fcm))).toEqual({ platform: "android", token: fcm });
  });
  it("leaves web push endpoints alone", () => {
    expect(nativeTarget("https://fcm.googleapis.com/fcm/send/abc")).toBeNull();
    expect(nativeTarget("https://web.push.apple.com/QF1")).toBeNull();
  });
  it("refuses junk tokens", () => {
    expect(() => nativeEndpoint("ios", "short")).toThrow();
    expect(() => nativeEndpoint("ios", "bad token with spaces and more text")).toThrow();
  });
  it("fills the web-push columns within their database checks", () => {
    expect(NATIVE_P256DH.length).toBeGreaterThanOrEqual(40);
    expect(NATIVE_P256DH.length).toBeLessThanOrEqual(200);
    expect(NATIVE_AUTH.length).toBeGreaterThanOrEqual(10);
    expect(NATIVE_AUTH.length).toBeLessThanOrEqual(100);
    expect(nativeEndpoint("android", "x".repeat(900)).length).toBeLessThan(1000);
  });
  it("opens only app paths from a tapped notification", () => {
    const o = "capacitor://localhost";
    expect(notificationPath("https://apex-coaching-os-web.vercel.app/client/?open=chat", o)).toBe("/client/?open=chat");
    expect(notificationPath("/start/", o)).toBe("/start/");
    expect(notificationPath("https://evil.example/x", o)).toBeNull();
    expect(notificationPath(42, o)).toBeNull();
  });
  it("gives Android app users the app settings route", () => expect(unblockHelp(ANDROID, 0, true)).toMatch(/Apps, then APEX/));
});

describe("18 and over", () => {
  it("only blocks creating an account until confirmed", () => {
    expect(adultCheckPassed("signup", false)).toBe(false);
    expect(adultCheckPassed("signup", true)).toBe(true);
    expect(adultCheckPassed("signin", false)).toBe(true);
  });
  it("records when it was confirmed", () => expect(adultMetadata(new Date("2026-12-30T18:00:00Z"))).toEqual({ adult_confirmed_at: "2026-12-30T18:00:00.000Z", adult_age: 18 }));
});
