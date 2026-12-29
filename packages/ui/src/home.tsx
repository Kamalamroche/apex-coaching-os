import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Icons } from "./icons";
import { CountUp } from "./motion";
import "./home.css";

/* The client home: a greeting header, the week as pills, and a bento of soft cards with 3D objects and liquid fills.
   Inspired by the layouts Kamal sent (9 Dec 2026); every picture is APEX's own (Higgsfield renders in public/home). */

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs a screen change inside a View Transition where the browser has one (Chrome, Safari 18+), so the old screen
 * melts into the new one instead of cutting. Elsewhere, or with reduced motion, it just runs.
 */
export function withTransition(change: () => void) {
  type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
  const d = typeof document !== "undefined" ? (document as Document & { startViewTransition?: (cb: () => void) => VT }) : null;
  if (!d?.startViewTransition || reduced()) { change(); return; }
  const t = d.startViewTransition(() => flushSync(change));
  // A transition the browser drops (the page resized, another one started) still makes the change: nothing to report.
  const quiet = () => {};
  t.ready.catch(quiet); t.finished.catch(quiet); t.updateCallbackDone.catch(quiet);
}

/** A press that tilts the card towards the finger, like pushing a real tile. */
function usePress3D() {
  const set = (e: PointerEvent<HTMLElement>, on: boolean) => {
    const el = e.currentTarget;
    if (!on) { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); el.classList.remove("pressing"); return; }
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
    el.classList.add("pressing");
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => set(e, true),
    onPointerUp: (e: PointerEvent<HTMLElement>) => set(e, false),
    onPointerLeave: (e: PointerEvent<HTMLElement>) => set(e, false),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => set(e, false),
  };
}

export function HomeHeader({ hello, name, date, initials, unread, onBell }: { hello: string; name: string; date: string; initials: string; unread?: boolean; onBell?: () => void }) {
  return (
    <header className="hm-head">
      <span className="hm-av" aria-hidden="true">{initials}</span>
      <div className="hm-hi">
        <b>{hello}, {name}</b>
        <small>{date}</small>
      </div>
      {onBell && (
        <button className="hm-bell" onClick={onBell} aria-label={unread ? "Messages, new message" : "Messages"}>
          <Icons.bell width={19} height={19} />
          {unread && <i />}
        </button>
      )}
    </header>
  );
}

export interface WeekPill { label: string; date: string | number; trained: boolean; planned: boolean; today: boolean }

/** The week as tall rounded pills: today filled in ink, a flame on days trained, a dot on days planned. */
export function WeekPills({ days }: { days: WeekPill[] }) {
  return (
    <div className="hm-week" role="list" aria-label="Your week">
      {days.map((d, i) => (
        <span key={d.label} role="listitem" className={`hm-day${d.today ? " today" : ""}${d.trained ? " done" : ""}`} style={{ ["--i" as string]: i }}
          aria-label={`${d.label} ${d.date}${d.trained ? ", trained" : d.today ? ", today" : d.planned ? ", planned" : ", rest"}`}>
          <small>{d.label.slice(0, 3)}</small>
          <b>{d.date}</b>
          {d.trained ? <Icons.flame width={11} height={11} /> : <i className={d.planned ? "on" : ""} />}
        </span>
      ))}
    </div>
  );
}

export type HomeTone = "sand" | "sky" | "sage" | "blush" | "ink" | "act";
export type HomeFill = "low" | "mid" | "high" | "done";

/** A section title over the bento, with an optional link on the right. */
export function HomeSect({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  return (
    <div className="hm-sect">
      <h2>{title}</h2>
      {link && onLink && <button onClick={onLink}>{link}</button>}
    </div>
  );
}

/**
 * A bento tile: a soft tinted card with a floating 3D object, a kicker, a big number and a line under it.
 * Tapping tilts it towards the finger, then opens what it shows.
 */
export function BentoCard({ tone = "sand", art, kicker, value, unit, sub, onOpen, wide, tall, children, label, className = "" }: {
  tone?: HomeTone; art?: string; kicker: ReactNode; value?: ReactNode; unit?: string; sub?: ReactNode; onOpen?: () => void;
  wide?: boolean; tall?: boolean; children?: ReactNode; label?: string; className?: string;
}) {
  const press = usePress3D();
  const Tag = onOpen ? "button" : "div";
  return (
    <Tag className={`hm-card t-${tone}${wide ? " wide" : ""}${tall ? " tall" : ""} ${className}`} onClick={onOpen ? () => withTransition(onOpen) : undefined} aria-label={label} {...(onOpen ? press : {})}>
      {art && <img className="hm-art" src={art} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
      <span className="hm-kick">{kicker}</span>
      {value !== undefined && <span className="hm-val">{value}{unit && <small>{unit}</small>}</span>}
      {sub && <span className="hm-sub">{sub}</span>}
      {children}
      {onOpen && <span className="hm-go" aria-hidden="true"><Icons.arrow width={15} height={15} /></span>}
    </Tag>
  );
}

/**
 * Liquid in a dark tile, like a phone charging: two waves drift across the surface, the level rises on a spring when
 * the card appears, and the colour says how far along it is (red, amber, green).
 */
export function WaveCard({ pct, level, kicker, value, unit, sub, onOpen, tall, label, art }: {
  art?: string; pct: number; level: HomeFill; kicker: ReactNode; value: number; unit?: string; sub?: ReactNode; onOpen?: () => void; tall?: boolean; label?: string;
}) {
  const press = usePress3D();
  const ref = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState(reduced());
  useEffect(() => {
    if (shown) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  // Never quite empty, so a wave always shows, and never past the top.
  const fill = Math.max(0.07, Math.min(0.94, pct));
  return (
    <button ref={ref} className={`hm-card hm-wave lv-${level}${tall ? " tall" : ""}`} onClick={onOpen ? () => withTransition(onOpen) : undefined} aria-label={label} {...press}
      style={{ ["--fill" as string]: shown ? fill : 0 } as CSSProperties}>
      {art && <img className="hm-art hm-wart" src={art} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
      <span className="hm-liquid" aria-hidden="true"><i className="w2" /><i className="w1" /><i className="body" /></span>
      <span className="hm-kick">{kicker}</span>
      <span className="hm-wpill"><Icons.water width={14} height={14} /><span>{shown ? <CountUp value={Math.round(pct * 100)} /> : 0}%</span></span>
      <span className="hm-wfoot">
        <span className="hm-val">{shown ? <CountUp value={value} /> : 0}{unit && <small>{unit}</small>}</span>
        {sub && <span className="hm-sub">{sub}</span>}
      </span>
    </button>
  );
}

/** The streak: a flame, the run in days, and the last seven days as dots (filled when a ring was closed). */
export function StreakCard({ art, days, best, week, onOpen, shields = 0 }: { art?: string; days: number; best: number; week: { label: string; closed: boolean; today: boolean }[]; onOpen?: () => void; shields?: number }) {
  return (
    <BentoCard tone="act" art={art} wide className="hm-streak" onOpen={onOpen} label={`${days} day streak, best ${best}`}
      kicker="Streak" value={<CountUp value={days} />} unit={days === 1 ? "day" : "days"} sub={<>{best > days ? `Best ${best} days` : days ? "Your best run yet" : "Close a ring to start one"}{shields > 0 && <span className="hm-shield" title="A shield saves your streak on a missed day. Earn one every 7 days."><Icons.shield /> {shields}</span>}</>}>
      <span className="hm-dots" aria-hidden="true">
        {week.map((d, i) => <span key={i} className={`${d.closed ? "on" : ""}${d.today ? " today" : ""}`} style={{ ["--i" as string]: i }}><i />{d.label}</span>)}
      </span>
    </BentoCard>
  );
}

/**
 * A full-width bento card that holds a short list (the coach's to-dos, the first week): the same soft tint and floating
 * 3D object as the tiles above, a big number in the head, then each item as a frosted row inside the card.
 */
export function ListCard({ tone = "sand", art, kicker, value, unit, sub, steps, onClose, closeLabel, label, children }: {
  tone?: HomeTone; art?: string; kicker: ReactNode; value?: ReactNode; unit?: string; sub?: ReactNode;
  /** Progress as segments under the number, like the streak's dots: how many are done out of how many. */
  steps?: { done: number; total: number }; onClose?: () => void; closeLabel?: string; label: string; children: ReactNode;
}) {
  return (
    <section className={`hm-card hm-lcard t-${tone}`} aria-label={label}>
      {art && <img className="hm-art hm-lart" src={art} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
      {onClose && <button className="hm-lclose" onClick={onClose} aria-label={closeLabel ?? "Hide"}><Icons.close width={14} height={14} /></button>}
      <div className="hm-lhead">
        <span className="hm-kick">{kicker}</span>
        {value !== undefined && <span className="hm-val">{value}{unit && <small>{unit}</small>}</span>}
        {sub && <span className="hm-sub">{sub}</span>}
        {steps && (
          <span className="hm-segs" aria-hidden="true">
            {Array.from({ length: steps.total }, (_, i) => <i key={i} className={i < steps.done ? "on" : ""} style={{ ["--i" as string]: i }} />)}
          </span>
        )}
      </div>
      <div className="hm-lrows">{children}</div>
    </section>
  );
}

/** The grid that holds the cards: two columns, cards rise in one after another. */
export function Bento({ children, label }: { children: ReactNode; label: string }) {
  return <section className="hm-bento" aria-label={label}>{children}</section>;
}
