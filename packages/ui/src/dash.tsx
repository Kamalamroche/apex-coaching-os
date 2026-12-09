import { useEffect, useRef, useState } from "react";
import type { DashBody, DashLook, DashLookId } from "@apex/core";
import { drawApexMark } from "./brandMark";
import { Icons } from "./icons";
import "./dash.css";

/* Dash, the APEX ostrich (9 Dec 2026). Original Higgsfield character in the website's grey studio.
   Clips are 5-second loops that start and end on the same frame, so moods change without a jump.
   Files: /dash/<clip>.mp4 with a /dash/<clip>.webp poster, /dash/look-<id>.webp for the collection. */

const clipSrc = (clip: string) => `/dash/${clip}.mp4`;
const posterSrc = (clip: string) => `/dash/${clip}.webp`;
export const dashLookSrc = (id: DashLookId) => `/dash/look-${id}.webp`;

const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One looping clip of Dash, or her still when motion is reduced. Cross-fades when the clip changes. */
export function DashClip({ clip, label }: { clip: string; label: string }) {
  const [shown, setShown] = useState(clip);
  const [fading, setFading] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (clip === shown) return;
    setFading(true);
    const t = window.setTimeout(() => { setShown(clip); setFading(false); }, 220);
    return () => window.clearTimeout(t);
  }, [clip, shown]);
  useEffect(() => { ref.current?.play?.().catch(() => { /* autoplay blocked: the poster stays */ }); }, [shown]);
  const still = reduceMotion();
  return (
    <div className={`dash-clip${fading ? " fading" : ""}`} role="img" aria-label={label}>
      {still ? <img src={posterSrc(shown)} alt="" /> : (
        <video ref={ref} key={shown} src={clipSrc(shown)} poster={posterSrc(shown)} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
      )}
    </div>
  );
}

/** Today's Dash: the progress shown as a character. Tapping opens her page. */
export function DashStage({ clip, mood, line, bodyLine, onOpen }: { clip: string; mood: string; line: string; bodyLine: string; onOpen: () => void }) {
  return (
    <button className="dash-stage" onClick={onOpen} aria-label={`Dash: ${line} Open Dash`}>
      <DashClip clip={clip} label={`Dash the ostrich, ${mood}`} />
      <span className="dash-kick">Dash</span>
      <span className="dash-copy">
        <b>{line}</b>
        <small>{bodyLine}</small>
      </span>
      <span className="dash-go" aria-hidden="true"><Icons.forward width={16} height={16} /></span>
    </button>
  );
}

/** Water: Dash fills with colour as the client drinks. Grey where the water hasn't reached yet. */
export function DashFill({ pct, label }: { pct: number; label: string }) {
  const p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  return (
    <div className="dash-fill" role="img" aria-label={label}>
      <img className="dash-fill-base" src={posterSrc("drink")} alt="" />
      <img className="dash-fill-top" src={posterSrc("drink")} alt="" style={{ clipPath: `inset(${(1 - p) * 100}% 0 0 0)` }} />
      <i className="dash-fill-line" style={{ top: `${(1 - p) * 100}%`, opacity: p > 0 && p < 1 ? 1 : 0 }} />
      <span className="dash-fill-pct num">{Math.round(p * 100)}%</span>
    </div>
  );
}

const BODY_NAMES: Record<DashBody, string> = { soft: "Soft", fit: "Fit", ripped: "Ripped" };

/** Dash's page: her body (streak), the looks to collect (Laurel ranks) and the share card. */
export function DashPage({ clip, line, body, bodyLine, looks, worn, onWear, onShare, onBack }: {
  clip: string; line: string; body: DashBody; bodyLine: string; looks: DashLook[]; worn: DashLookId;
  onWear: (id: DashLookId) => void; onShare: () => void; onBack: () => void;
}) {
  const bodies: DashBody[] = ["soft", "fit", "ripped"];
  const at = bodies.indexOf(body);
  return (
    <div className="dash-page" role="dialog" aria-modal="true" aria-label="Dash">
      <div className="dash-page-top">
        <button className="iconbtn" onClick={onBack} aria-label="Back"><Icons.back width={18} height={18} /></button>
        <span className="eyebrow">Your training buddy</span>
        <span style={{ width: 36 }} />
      </div>
      <div className="dash-hero"><DashClip clip={clip} label="Dash the ostrich" /><img className="dash-hero-look" src={dashLookSrc(worn)} alt="" /></div>
      <h1 className="h1">Dash</h1>
      <p className="sub">{line}</p>
      <button className="btn act block" onClick={onShare}><Icons.share width={16} height={16} /> Share "Dash and I"</button>

      <section className="dash-sec" aria-label="Dash's body">
        <div className="sect"><h2 className="h3">Her body follows your streak</h2></div>
        <p className="small">{bodyLine}</p>
        <div className="dash-bodies">
          {bodies.map((b, i) => (
            <div key={b} className={`dash-body${i <= at ? " on" : ""}${b === body ? " now" : ""}`}>
              <img src={posterSrc(`idle-${b}`)} alt="" />
              <small>{BODY_NAMES[b]}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="dash-sec" aria-label="Dash collection">
        <div className="sect"><h2 className="h3">Collect her looks</h2><span className="tiny num">{looks.filter((l) => l.unlocked).length} of {looks.length}</span></div>
        <p className="small">Every Laurel rank you reach with your coach's workouts unlocks a new Dash. Tap one to wear it on your share cards.</p>
        <div className="dash-looks">
          {looks.map((l) => (
            <button key={l.id} className={`dash-look${l.unlocked ? "" : " locked"}${l.id === worn ? " worn" : ""}`} disabled={!l.unlocked} onClick={() => onWear(l.id)} aria-pressed={l.id === worn} aria-label={`${l.name}: ${l.status}`}>
              <img src={dashLookSrc(l.id)} alt="" />
              <b>{l.name}</b>
              <small>{l.id === worn ? "Wearing" : l.status}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

/** The "Dash and I" card, 1080x1350: Dash in the grey studio, the line, the coach and the APEX mark. */
export async function drawDashCard(opts: { picture: string; line: string; name: string; coach: string; site: string }): Promise<HTMLCanvasElement> {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#D9D8D5";
  g.fillRect(0, 0, W, H);
  try {
    const img = await loadImage(opts.picture);
    const s = Math.max(W / img.width, 1050 / img.height);
    g.drawImage(img, (W - img.width * s) / 2, 0, img.width * s, img.height * s);
  } catch { /* the card still works without the picture */ }
  g.fillStyle = "#F4F3F0";
  g.fillRect(0, 1050, W, 300);
  g.fillStyle = "#EE3F1E";
  g.font = "700 26px 'JetBrains Mono', monospace";
  g.fillText(`${opts.name.toUpperCase()} · TRAINED BY ${opts.coach.toUpperCase()}`, 64, 1112);
  g.fillStyle = "#1F1D1B";
  g.font = "800 58px Archivo, system-ui, sans-serif";
  const words = opts.line.toUpperCase().split(" ");
  let row = "", y = 1186;
  for (const w of words) {
    const test = row ? `${row} ${w}` : w;
    if (g.measureText(test).width > W - 128 && row) { g.fillText(row, 64, y); row = w; y += 64; }
    else row = test;
  }
  g.fillText(row, 64, y);
  drawApexMark(g, W - 64 - 56, 1090, 56);
  g.fillStyle = "#5E5A55";
  g.font = "500 24px Inter, system-ui, sans-serif";
  g.fillText(`Made with APEX · ${opts.site}`, 64, H - 40);
  return c;
}
