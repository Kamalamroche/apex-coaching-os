import { quickLogItems, type QuickLogId } from "@apex/core";
import { Icons, Sheet, type IconName } from "@apex/ui";
import type { CSSProperties } from "react";
import { useFeatures } from "../data/features";

const LOOK: Record<QuickLogId, { icon: IconName; tint: string }> = {
  workout: { icon: "play", tint: "var(--act)" },
  checkin: { icon: "check", tint: "var(--viz-3)" },
  weight: { icon: "up", tint: "var(--viz-1)" },
  food: { icon: "food", tint: "var(--viz-2)" },
  water: { icon: "water", tint: "var(--viz-1)" },
  photo: { icon: "camera", tint: "var(--viz-4)" },
  message: { icon: "chat", tint: "var(--good)" },
};

/** The round "+" beside the tab bar. */
export function QuickButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return <button aria-label="Quick log" aria-expanded={open} onClick={onClick}><Icons.plus /></button>;
}

/** What the "+" opens: big tiles near the bottom of the screen, so one thumb reaches all of them. */
export function QuickLogSheet({ onPick, onClose }: { onPick: (id: QuickLogId) => void; onClose: () => void }) {
  const on = useFeatures();
  const items = quickLogItems(on);
  return (
    <Sheet onClose={onClose} label="Quick log">
      <div className="ql-head"><h2 className="h2" style={{ margin: 0 }}>Quick log</h2><span className="tiny">Pull down to close</span></div>
      <div className="ql-grid">
        {items.map((i) => {
          const Icon = Icons[LOOK[i.id].icon];
          return (
            <button key={i.id} className={`ql-tile${i.id === "workout" ? " wide" : ""}`} style={{ "--tint": LOOK[i.id].tint } as CSSProperties} onClick={() => onPick(i.id)}>
              <span className="ql-ico"><Icon /></span>
              <span className="ql-txt"><b>{i.label}</b><span>{i.sub}</span></span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
