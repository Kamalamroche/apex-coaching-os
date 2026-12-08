import { Icons } from "@apex/ui";
import { AuthShell } from "./AuthShell";

const SEEN_KEY = "apex.client.welcome";

/** True once the client has passed the welcome screen in this browser tab. Storage can be blocked
 *  (private mode, in-app browsers), so failures simply show the screen again. */
export function welcomeSeen(): boolean {
  try { return sessionStorage.getItem(SEEN_KEY) === "1"; } catch { return false; }
}

function markSeen() {
  try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* storage blocked: nothing to remember */ }
}

/**
 * Client welcome, in the website's look since 8 Dec 2026: the same split page as sign-in (AuthShell: daylight coach-and-client
 * photo, warm paper, Archivo caps), so welcome and sign-in read as one flow. Shown before sign-in, and once per visit in the demo.
 * (Was a full-bleed burgundy Pilates studio photo, kept at /welcome/pilates.webp.)
 */
export function Welcome({ onContinue, demo }: { onContinue: (mode: "signup" | "signin") => void; demo: boolean }) {
  const go = (mode: "signup" | "signin") => { markSeen(); onContinue(mode); };
  return (
    <AuthShell side="client">
      <div className="au-welcome">
        <span className="au-kick">Welcome to APEX</span>
        <h1 className="au-h">Train with purpose. <b>Move with grace.</b></h1>
        <p className="au-sub">Coach-built plans, guided sessions and real progress, all in one calm place.</p>
        <div className="au-go">
          <button className="btn act block" onClick={() => go("signup")}>{demo ? "Open my training" : "Get started"} <Icons.arrow width={15} height={15} aria-hidden="true" /></button>
          {!demo && <button className="btn ghost block" onClick={() => go("signin")}>I already have an account</button>}
        </div>
      </div>
    </AuthShell>
  );
}
