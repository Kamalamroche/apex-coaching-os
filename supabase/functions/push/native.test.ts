import { describe, expect, it } from "vitest";
import { nativeEndpoint } from "../../../packages/core/src/push";
import { apnsBody, apnsJwt, b64u, fcmBody, googleAssertion, nativeTarget, unb64u } from "./index";

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

async function pem(key: CryptoKey): Promise<string> {
  const der = new Uint8Array(await subtle.exportKey("pkcs8", key));
  const b64 = btoa(String.fromCharCode(...der));
  return `-----BEGIN PRIVATE KEY-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END PRIVATE KEY-----\n`;
}
const parts = (jwt: string) => jwt.split(".").map((p, i) => (i < 2 ? JSON.parse(new TextDecoder().decode(unb64u(p))) : p));
const msg = { title: "Kamal", body: "Great session", url: "https://apex-coaching-os-web.vercel.app/client/?open=chat", tag: "apex-messages" };

describe("native push in the push function", () => {
  it("reads the same endpoints the app saves", () => {
    const t = "f".repeat(64);
    expect(nativeTarget(nativeEndpoint("ios", t))).toEqual({ platform: "ios", token: t });
    expect(nativeTarget(nativeEndpoint("android", `abc:${t}`))).toEqual({ platform: "android", token: `abc:${t}` });
    expect(nativeTarget("https://fcm.googleapis.com/fcm/send/xyz")).toBeNull();
  });

  it("signs Apple's token with the .p8 key (ES256)", async () => {
    const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const jwt = await apnsJwt({ key: await pem(pair.privateKey), keyId: "ABC123DEFG", teamId: "TEAM123456" }, 1_767_000_000_000);
    const [h, c, s] = parts(jwt);
    expect(h).toEqual({ alg: "ES256", kid: "ABC123DEFG" });
    expect(c).toEqual({ iss: "TEAM123456", iat: 1_767_000_000 });
    const [a, b] = jwt.split(".");
    expect(await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, unb64u(s as string), enc.encode(`${a}.${b}`))).toBe(true);
  });

  it("signs the Google service-account assertion (RS256), keys pasted with \\n escapes too", async () => {
    const pair = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const escaped = (await pem(pair.privateKey)).replace(/\n/g, "\\n");
    const jwt = await googleAssertion({ project_id: "apex", client_email: "push@apex.iam.gserviceaccount.com", private_key: escaped }, 1_767_000_000_000);
    const [h, c, s] = parts(jwt);
    expect(h).toEqual({ alg: "RS256", typ: "JWT" });
    expect(c).toMatchObject({ iss: "push@apex.iam.gserviceaccount.com", aud: "https://oauth2.googleapis.com/token", exp: 1_767_003_600 });
    const [a, b] = jwt.split(".");
    expect(await subtle.verify("RSASSA-PKCS1-v1_5", pair.publicKey, unb64u(s as string), enc.encode(`${a}.${b}`))).toBe(true);
    expect(b64u(new Uint8Array([1]))).toBe("AQ");
  });

  it("carries the page to open in both formats", () => {
    expect(apnsBody(msg)).toEqual({ aps: { alert: { title: "Kamal", body: "Great session" }, sound: "default", "thread-id": "apex-messages" }, url: msg.url });
    expect(fcmBody("tok", msg).message).toMatchObject({ token: "tok", notification: { title: "Kamal" }, data: { url: msg.url } });
  });
});
