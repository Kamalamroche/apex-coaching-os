import { swipeIntent, swipeRowOffset, swipeRowProgress, tipDismissed, tipShouldShow, type SwipeDir, type SwipeOptions } from "@apex/core";
import { useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode } from "react";
import "./pageLook.css";

/* Swipes for the client app (25 Dec 2026). Every swipe is a shortcut: the same action always has a button too,
   so a mouse, a keyboard and a screen reader can still do everything. */

/** Places that own their own drag (fields, chart scrubbers, sliders, other swipe areas) never start a page swipe. */
const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest("input,textarea,select,[contenteditable],[data-noswipe],svg,[role=img],[role=slider],.swipe");

/** Pointer handlers that read a finished swipe on an element (touch and pen; a mouse drag only with `mouse`).
    Sideways swipes set touch-action so the page still scrolls up and down under the finger. */
const SWIPED = "apex.swiped";
/** Remember that this person has swiped at least once, so swipe tips stop coming back. */
export function markSwiped() { try { localStorage.setItem(SWIPED, "1"); } catch { /* private mode */ } }

export function useSwipe(on: Partial<Record<SwipeDir, () => void>>, opts: SwipeOptions & { mouse?: boolean } = {}) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const handlers = useRef(on);
  handlers.current = on;
  const sideways = !!(on.left || on.right);
  const vertical = !!(on.up || on.down);
  return {
    style: { touchAction: sideways && !vertical ? "pan-y" : vertical && !sideways ? "pan-x" : sideways ? "none" : "auto" } as CSSProperties,
    onPointerDown: (e: PointerEvent) => {
      if ((e.pointerType === "mouse" && !opts.mouse) || typing(e.target)) return;
      start.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dir = swipeIntent(e.clientX - s.x, e.clientY - s.y, performance.now() - s.t, opts);
      if (dir && handlers.current[dir]) { markSwiped(); handlers.current[dir]!(); }
    },
    onPointerCancel: () => { start.current = null; },
  };
}

export interface RowAction {
  label: string;
  icon?: ReactNode;
  /** A colour token, e.g. var(--good). */
  tone?: string;
  onAct: () => void;
}

/** A row that slides: pull it right for `right`, left for `left`. Past the fire point the action shows full colour
    and the phone ticks; letting go there runs it, anywhere else the row springs back. */
export function SwipeRow({ children, right, left, className = "", ...rest }: { children: ReactNode; right?: RowAction; left?: RowAction; className?: string } & Omit<HTMLAttributes<HTMLDivElement>, "children">) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; on: boolean; id: number; fired: boolean } | null>(null);
  const moved = useRef(false);
  const [dx, setDx] = useState(0);
  const width = ref.current?.clientWidth ?? 360;
  const p = swipeRowProgress(dx, width);
  const act = dx > 0 ? right : dx < 0 ? left : undefined;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((!right && !left) || typing(e.target) || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId, fired: false };
    moved.current = false;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const x = e.clientX - d.x;
    const y = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) { drag.current = null; return; }
      if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(y) * 1.4) return;
      d.on = true;
      moved.current = true;
      ref.current?.setPointerCapture(d.id);
    }
    const clamped = (x > 0 && !right) || (x < 0 && !left) ? 0 : x;
    const nowFull = swipeRowProgress(clamped, width) >= 1;
    if (nowFull !== d.fired) { d.fired = nowFull; if (nowFull) navigator.vibrate?.(8); }
    setDx(clamped);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.on && swipeRowProgress(dx, width) >= 1 && act) { markSwiped(); act.onAct(); }
    setDx(0);
  };

  return (
    <div
      ref={ref}
      {...rest}
      className={`swr ${dx > 0 ? "go-r" : dx < 0 ? "go-l" : ""} ${p >= 1 ? "full" : ""} ${className}`}
      style={{ ...rest.style, "--p": p } as CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => { drag.current = null; setDx(0); }}
      onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } }}
    >
      {act && (
        <div className={`swr-act ${dx > 0 ? "r" : "l"}`} style={{ "--tint": act.tone ?? "var(--act)" } as CSSProperties} aria-hidden="true">
          {act.icon}<span>{act.label}</span>
        </div>
      )}
      <div className="swr-body" style={{ transform: dx ? `translateX(${swipeRowOffset(dx, width)}px)` : undefined, transition: drag.current?.on ? "none" : undefined }}>{children}</div>
    </div>
  );
}

/** A small line that teaches a swipe once, then stays quiet: hidden after the first time it is dismissed or used. */
export function SwipeTip({ id, children }: { id: string; children: ReactNode }) {
  const key = `apex.swipetip.${id}`;
  // "Got it" hides the tip; it comes back after a week (twice at most) only if the person still hasn't swiped.
  const [shown, setShown] = useState(() => { try { return tipShouldShow(localStorage.getItem(key), !!localStorage.getItem(SWIPED), Date.now()); } catch { return false; } });
  if (!shown) return null;
  const hide = () => { setShown(false); try { localStorage.setItem(key, tipDismissed(localStorage.getItem(key), Date.now())); } catch { /* private mode */ } };
  return (
    <div className="swr-tip" role="note">
      <span className="swr-tip-hand" aria-hidden="true" />
      <span className="grow">{children}</span>
      <button type="button" className="link" onClick={hide}>Got it</button>
    </div>
  );
}

/** A soft tinted panel in the home bento style. `tint` is a colour token. */
export function Tint({ tint = "var(--gold)", className = "", children, as: Tag = "div", ...rest }: { tint?: string; className?: string; children: ReactNode; as?: "div" | "section" } & Omit<HTMLAttributes<HTMLElement>, "children">) {
  return <Tag {...rest} className={`tn ${className}`} style={{ ...rest.style, "--tint": tint } as CSSProperties}>{children}</Tag>;
}
