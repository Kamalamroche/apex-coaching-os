import { loadCopy, loadEntries, loadWeeks, sampleLoadEntries, RANGE_HIGH, RANGE_LOW, RANGE_WEEKS } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { LoadHero, LoadSessions, LoadTrend, Sheet, trendAt } from "@apex/ui";
import { useMemo, useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { useActivities } from "../../data/ActivityContext";
import { useStore } from "../../data/StoreContext";

const WEEKS = 16;

/** Weekly load: every session as minutes × effort, this week against the client's own range from the four weeks before. */
export function WeeklyLoad() {
  const store = useStore();
  const { history } = useApexState(store);
  const { activities } = useActivities();
  const { mode, coachName } = useAppInfo();
  const weeks = useMemo(() => {
    const items = mode === "demo" ? sampleLoadEntries() : loadEntries(history.sessions ?? [], activities);
    return loadWeeks(items, WEEKS);
  }, [mode, history.sessions, activities]);
  const [sel, setSel] = useState(WEEKS - 1);
  const [info, setInfo] = useState(false);
  const week = weeks[sel]!;
  const current = sel === WEEKS - 1;
  const copy = loadCopy(week, current, coachName);
  return (
    <>
      <LoadHero week={week} title={copy.title} note={copy.note} current={current} at={trendAt(sel, WEEKS)}
        hasPrev={sel > 0} hasNext={!current} onPrev={() => setSel((i) => Math.max(0, i - 1))} onNext={() => setSel((i) => Math.min(WEEKS - 1, i + 1))}
        onInfo={() => setInfo(true)} />
      <LoadTrend weeks={weeks} sel={sel} onSelect={setSel} />
      <section>
        <div className="sect"><h2 className="h2">{current ? "Sessions this week" : "Sessions that week"}</h2><span className="small">Data</span></div>
        <LoadSessions items={week.items} status={week.status} />
      </section>
      {info && (
        <Sheet onClose={() => setInfo(false)} label="How load works">
          <h2 className="h2">How load works</h2>
          <div className="wl-explain">
            <p><b>Load = minutes × effort.</b> After each session you rate how hard it felt from 1 to 10 (RPE). A 50-minute session at RPE 7 scores 350. Sessions with no rating count as 5.</p>
            <p><b>Your range</b> comes from your last {RANGE_WEEKS} weeks: {Math.round(RANGE_LOW * 100)}% to {Math.round(RANGE_HIGH * 100)}% of your average week. Staying in it builds fitness steadily; a big jump above it raises the risk of soreness and injury.</p>
            <p>Strength sessions, runs, rides, swims and walks all count, including those brought in from Strava and other apps. {coachName} plans your training: tell them if a week feels like too much.</p>
          </div>
          <button className="btn" onClick={() => setInfo(false)}>Got it</button>
        </Sheet>
      )}
    </>
  );
}
