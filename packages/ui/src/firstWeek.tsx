import type { FirstWeekProgress, FirstWeekStep, FirstWeekStepId } from "@apex/core";
import { Icons, type IconName } from "./icons";
import { Celebrate } from "./motion";
import { ListCard } from "./home";

/* The first-week journey on Today, in the bento look (25 Dec 2026): progress segments, then each step as a frosted row.
   The next step is the only one with a button, so there's always one clear thing to do. */

const ICON: Record<FirstWeekStepId, IconName> = { intake: "note", notifications: "bell", workout: "train", habit: "food", hello: "chat", checkin: "check" };

export function FirstWeekCard({ steps, progress, onStep, onHide }: { steps: FirstWeekStep[]; progress: FirstWeekProgress; onStep: (id: FirstWeekStepId) => void; onHide: () => void }) {
  return (
    <div className="fw-card">
      {progress.complete && <Celebrate />}
      <ListCard tone="sage" art="/home/first-week.webp" label="Your first week" kicker="Your first week"
        value={<>{progress.done}<small className="fw-of">/{progress.total}</small></>}
        sub={progress.complete ? "All done. You're off." : "Six small wins to get going"}
        steps={{ done: progress.done, total: progress.total }} onClose={onHide} closeLabel="Hide your first week">
        {steps.map((s, i) => {
          const I = Icons[ICON[s.id]];
          const next = progress.next?.id === s.id;
          const cls = `hm-lrow${s.done ? " done" : ""}${next ? " next" : ""}`;
          const body = (
            <>
              <span className="hm-ltick" aria-hidden="true">{s.done ? <Icons.check width={14} height={14} /> : <I width={15} height={15} />}</span>
              <span className="grow">
                <b>{s.title}</b>
                {next && <small>{s.why}</small>}
              </span>
            </>
          );
          if (s.done) return <div key={s.id} className={cls} style={{ ["--i" as string]: i }}>{body}</div>;
          if (next) return <div key={s.id} className={cls} style={{ ["--i" as string]: i }}>{body}<button className="btn act sm" onClick={() => onStep(s.id)}>{s.action}</button></div>;
          return <button key={s.id} className={cls} style={{ ["--i" as string]: i }} onClick={() => onStep(s.id)} aria-label={s.title}>{body}<Icons.forward className="hm-lgo" width={15} height={15} /></button>;
        })}
      </ListCard>
    </div>
  );
}
