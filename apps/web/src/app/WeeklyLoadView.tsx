import { firstName, loadCopy, loadEntries, loadWeeks, sampleLoadEntries, RANGE_HIGH, RANGE_LOW, RANGE_WEEKS, type LoadWeek } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { Label, LoadHero, LoadSessions, LoadTrend, Sheet, trendAt } from "@apex/ui";
import { useMemo, useState } from "react";
import { useAppInfo } from "./AppContext";
import { useActivities } from "../data/ActivityContext";
import { useStore } from "../data/StoreContext";

const WEEKS = 16;

/** The client's last 16 weeks of load, from the store's sessions and the activities (sample history in the demo). */
export function useLoadWeeks(): LoadWeek[] {
  const store = useStore();
  const { history } = useApexState(store);
  const { activities } = useActivities();
  const { mode } = useAppInfo();
  return useMemo(() => loadWeeks(mode === "demo" ? sampleLoadEntries() : loadEntries(history.sessions ?? [], activities), WEEKS), [mode, history.sessions, activities]);
}

/** Weekly load: every session as minutes × effort, this week against the client's own range from the four weeks before.
    The client sees it under Progress; the coach sees the same page on the client's profile, in the coach's words. */
export function WeeklyLoadView({ client }: { client?: string } = {}) {
  const { coachName } = useAppInfo();
  const weeks = useLoadWeeks();
  const [sel, setSel] = useState(WEEKS - 1);
  const [info, setInfo] = useState(false);
  const week = weeks[sel]!;
  const current = sel === WEEKS - 1;
  const who = client ? firstName(client) || "your client" : undefined;
  const copy = loadCopy(week, current, coachName, who);
  return (
    <>
      {client && <div className="sect"><h2 className="h2">{who}'s weekly load</h2><Label kind="insight">Insight</Label></div>}
      <LoadHero week={week} title={copy.title} note={copy.note} current={current} at={trendAt(sel, WEEKS)}
        hasPrev={sel > 0} hasNext={!current} onPrev={() => setSel((i) => Math.max(0, i - 1))} onNext={() => setSel((i) => Math.min(WEEKS - 1, i + 1))}
        onInfo={() => setInfo(true)} />
      <LoadTrend weeks={weeks} sel={sel} onSelect={setSel} rangeLabel={client ? "Range" : undefined} />
      <section>
        <div className="sect"><h2 className="h2">{current ? "Sessions this week" : "Sessions that week"}</h2><Label kind="data">Data</Label></div>
        <LoadSessions items={week.items} status={week.status} />
      </section>
      {info && (
        <Sheet onClose={() => setInfo(false)} label="How load works">
          <h2 className="h2">How load works</h2>
          <div className="wl-explain">
            <p><b>Load = minutes × effort.</b> After each session {who ?? "you"} rate{who ? "s" : ""} how hard it felt from 1 to 10 (RPE). A 50-minute session at RPE 7 scores 350. Sessions with no rating count as 5.</p>
            <p><b>The range</b> comes from the last {RANGE_WEEKS} weeks: {Math.round(RANGE_LOW * 100)}% to {Math.round(RANGE_HIGH * 100)}% of an average week. Staying in it builds fitness steadily; a big jump above it raises the risk of soreness and injury.</p>
            <p>{client
              ? `Strength sessions, runs, rides, swims and walks all count, including those ${who} brings in from Strava and other apps. It is a guide for your planning: the programme stays yours.`
              : `Strength sessions, runs, rides, swims and walks all count, including those brought in from Strava and other apps. ${coachName} plans your training: tell them if a week feels like too much.`}</p>
          </div>
          <button className="btn" onClick={() => setInfo(false)}>Got it</button>
        </Sheet>
      )}
    </>
  );
}
