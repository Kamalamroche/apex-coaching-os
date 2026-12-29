import { sheetCloses, sheetOffset } from "@apex/core";
import { useEffect, useRef, type ReactNode } from "react";

const SKIP = "input,textarea,select,[data-noswipe],[role=slider],.swipe";

/**
 * Bottom sheet. Closes on scrim tap, Escape, or a pull down with one thumb
 * (from the handle, or from anywhere while the sheet is scrolled to the top).
 */
export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number } | null = null;
    let dragging = false;
    let dy = 0;
    const set = (px: number, anim: boolean) => {
      el.style.transition = anim ? "transform .22s ease-out" : "none";
      el.style.transform = px ? `translateY(${px}px)` : "";
    };
    const down = (e: TouchEvent) => {
      const t = e.target as HTMLElement;
      const onHandle = !!t.closest(".sheet-grab");
      if (!onHandle && (el.scrollTop > 0 || t.closest(SKIP))) { start = null; return; }
      const p = e.touches[0];
      if (!p) return;
      start = { x: p.clientX, y: p.clientY, t: performance.now() };
      dragging = false; dy = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const p = e.touches[0];
      if (!p) return;
      const ddy = p.clientY - start.y, ddx = p.clientX - start.x;
      if (!dragging) {
        if (Math.abs(ddy) < 8 || Math.abs(ddx) > Math.abs(ddy) || ddy < 0) { if (Math.abs(ddx) > 8 || ddy < -8) start = null; return; }
        dragging = true;
      }
      e.preventDefault();
      dy = ddy;
      set(sheetOffset(dy), false);
    };
    const up = () => {
      if (!start || !dragging) { start = null; return; }
      const v = dy / Math.max(1, performance.now() - start.t);
      start = null; dragging = false;
      if (sheetCloses(dy, v, el.offsetHeight)) { set(el.offsetHeight, true); window.setTimeout(() => close.current(), 180); }
      else set(0, true);
    };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
    };
  }, []);

  return (
    <div className="scrim" onClick={onClose}>
      <div ref={ref} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={label}>
        <div className="sheet-grab" aria-hidden="true"><i /></div>
        {children}
      </div>
    </div>
  );
}
