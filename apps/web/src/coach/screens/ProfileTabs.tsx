import { groupOfTab, groupProfileTabs, stepProfileTab } from "@apex/core";
import { SwipeTip, useSwipe } from "@apex/ui";
import { useEffect, useMemo, useRef, type ReactNode } from "react";

/**
 * Client profile navigation: five groups on top, the open group's tabs underneath (only when it has more than one).
 * `badge` adds a note such as "2 new"; a group shows a dot when any of its tabs has one.
 */
export function ProfileTabs<T extends string>({ tabs, tab, setTab, badge }: { tabs: readonly T[]; tab: T; setTab: (t: T) => void; badge?: (t: T) => string | null }) {
  const groups = useMemo(() => groupProfileTabs(tabs), [tabs]);
  const open = groupOfTab(groups, tab) ?? groups[0];
  const sub = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  /* the tab strip scrolls sideways on a phone when a group has many tabs: keep the open tab in sight */
  useEffect(() => {
    for (const strip of [top.current, sub.current]) {
      const on = strip?.querySelector<HTMLElement>("button.on");
      if (!strip || !on) continue;
      const l = on.offsetLeft - strip.offsetLeft, r = l + on.offsetWidth;
      if (l < strip.scrollLeft || r > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: Math.max(0, r - strip.clientWidth + 8) });
    }
  }, [tab]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="chips" ref={top} role="tablist" aria-label="Client sections">
        {groups.map((g) => {
          const dot = g.tabs.some((t) => badge?.(t));
          return (
            <button key={g.id} role="tab" aria-selected={open?.id === g.id} className={`chip ${open?.id === g.id ? "on" : ""}`} onClick={() => { if (open?.id !== g.id) setTab(g.tabs[0]!); }}>
              {g.label}{dot && <i className="pt-dot" aria-label="Something new" />}
            </button>
          );
        })}
      </div>
      {open && open.tabs.length > 1 && (
        <div className="seg pt-sub" ref={sub} role="tablist" aria-label={open.label}>
          {open.tabs.map((t) => {
            const b = badge?.(t);
            return <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}{b ? ` · ${b}` : ""}</button>;
          })}
        </div>
      )}
    </div>
  );
}

/** The open tab's content: swipe left for the next tab, right for the one before. The tab buttons above still work. */
export function ProfileSwipe<T extends string>({ tabs, tab, setTab, children }: { tabs: readonly T[]; tab: T; setTab: (t: T) => void; children: ReactNode }) {
  const go = (dir: 1 | -1) => { const t = stepProfileTab(tabs, tab, dir); if (t) setTab(t); };
  const swipe = useSwipe({ left: () => go(1), right: () => go(-1) });
  return (
    <div className="pf-body stack" {...swipe}>
      <SwipeTip id="profile">Swipe left or right to move between {"this client's"} tabs.</SwipeTip>
      {children}
    </div>
  );
}
