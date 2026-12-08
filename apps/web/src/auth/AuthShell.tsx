import { ApexLogo, Icons } from "@apex/ui";
import type { ReactNode } from "react";

/**
 * Sign-in pages in the website's look (8 Dec 2026, Kamal's reference IMG_8012: photo on the left, form on the right).
 * Left: a daylight studio photo of a coach with a client (Higgsfield), the logo and one line on what APEX is.
 * Right: the page's own content on the warm off-white website paper. Phones: the photo becomes a short band on top.
 */
const PITCH = {
  coach: { line: "Coaching software for personal trainers who write the plan.", points: ["Free for your first 3 clients", "Every feature on every plan", "Nothing reaches a client until you approve it"] },
  client: { line: "Your coach's plan, in your pocket.", points: ["Today's session, ready when you are", "Log meals, steps and check-ins in seconds", "Message your coach any time"] },
};

export function AuthShell({ children, foot, side = "coach" }: { children: ReactNode; foot?: ReactNode; side?: "coach" | "client" }) {
  const pitch = PITCH[side];
  return (
    <div className="au">
      <aside className="au-media">
        <img src="/site/signin.webp" alt="" />
        <a href="/" className="au-logo" aria-label="APEX home"><ApexLogo height={20} /></a>
        <div className="au-pitch">
          <p>{pitch.line}</p>
          <ul>
            {pitch.points.map((t) => <li key={t}><Icons.check width={14} height={14} aria-hidden="true" />{t}</li>)}
          </ul>
        </div>
      </aside>
      <main className="au-main">
        <a href="/" className="au-back"><Icons.back width={16} height={16} aria-hidden="true" />Back to the website</a>
        <div className="au-body">{children}</div>
        <footer className="au-foot">
          {foot}
          <a href="/legal/#terms">Terms</a>
          <a href="/legal/#privacy">Privacy</a>
        </footer>
      </main>
    </div>
  );
}
