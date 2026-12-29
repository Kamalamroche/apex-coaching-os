import {
  HERO_IMAGES, MEASURE_STARTERS, MEASURES_MAX, MEASURE_NAME_MAX, MEASURE_UNIT_MAX, SHELF_MAX, SHELF_NOTE_MAX, SHELF_TITLE_MAX, TASK_NOTE_MAX, TASK_TITLE_MAX,
  dueLabel, formatMeasure, localDate, measureProblem, measureTrend, seriesOf, shelfCover, shelfFromDay, shelfMeta, sortTasks, taskCounts, taskFromTemplate, taskProblem, taskState, tasksForToday,
  type ClientTask, type CustomMeasure, type MeasureEntry, type ShelfSession, type TaskTemplate, type Workout,
} from "@apex/core";
import { HeroBackdrop, Icons, Label, ListCard, MetricRow, MetricRows, Sheet, Spark, EntryList, type IconName } from "@apex/ui";
import { useCallback, useEffect, useState } from "react";
import { useCoaching } from "../data/coaching";
import { useStore } from "../data/StoreContext";

const newId = () => crypto.randomUUID();
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/* ───────────── Tasks ───────────── */

function useTasks(clientId: string) {
  const api = useCoaching();
  const [list, setList] = useState<ClientTask[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api?.tasks.list(clientId).then(setList, (e: Error) => setErr(e.message)); }, [api, clientId]);
  useEffect(load, [load]);
  return { api, list, setList, err, load };
}

/** Client Today: the coach's to-dos, ticked off in one tap. Hidden when there's nothing to do. */
export function TodayTasks({ coachName, say }: { coachName: string; say?: (m: string) => void }) {
  const { api, list, setList } = useTasks("me");
  if (!api || !list) return null;
  const today = localDate(new Date());
  const shown = tasksForToday(list, today, startOfToday());
  if (!shown.length) return null;
  const tick = async (t: ClientTask) => {
    const done = !t.doneAt;
    setList(list.map((x) => (x.id === t.id ? { ...x, doneAt: done ? new Date().toISOString() : null } : x)));
    try {
      await api.tasks.setDone(t.id, done);
      if (done) say?.(`Done · ${coachName} can see it`);
    } catch (e) {
      setList(list);
      say?.(errText(e));
    }
  };
  const left = shown.filter((t) => !t.doneAt).length;
  const lateCount = shown.filter((t) => taskState(t, today) === "late").length;
  return (
    <div className="tk-today">
      <ListCard tone="sand" art="/home/todo.webp" label={`To do from ${coachName}`} kicker={`To do from ${coachName}`}
        value={left} unit={left ? "left" : "all done"}
        sub={!left ? "Nice work. Your coach can see it." : lateCount ? `${lateCount} running late. Tap one when it's done.` : "Tap one when it's done."}
        steps={{ done: shown.length - left, total: shown.length }}>
        {shown.map((t, i) => {
          const state = taskState(t, today);
          return (
            <button key={t.id} className={`hm-lrow${t.doneAt ? " done" : ""}`} style={{ ["--i" as string]: i }} onClick={() => void tick(t)} aria-pressed={!!t.doneAt}>
              <span className={`hm-ltick${t.doneAt ? " on" : ""}`} aria-hidden>{t.doneAt && <Icons.check width={14} height={14} />}</span>
              <span className="grow">
                <b>{t.title}</b>
                {t.note && <small>{t.note}</small>}
              </span>
              <span className={`hm-ldue ${state}`}>{dueLabel(t, today)}</span>
            </button>
          );
        })}
      </ListCard>
    </div>
  );
}

/** Coach: one client's tasks, with templates for the ones you give everyone. */
export function CoachTasksTab({ clientId, clientName, say }: { clientId: string; clientName: string; say: (m: string) => void }) {
  const { api, list, err, load } = useTasks(clientId);
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [due, setDue] = useState<number | null>(2);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api?.templates.list().then(setTemplates, () => setTemplates([])); }, [api]);
  const first = clientName.split(" ")[0] ?? clientName;
  if (!api) return <div className="card small">Tasks aren't available here.</div>;
  if (err) return <div className="card small">{err}</div>;
  if (!list) return <div className="card small">Loading…</div>;
  const today = localDate(new Date());
  const counts = taskCounts(list, today);
  const give = async (t: Omit<TaskTemplate, "id">) => {
    const problem = taskProblem(t);
    if (problem) { say(problem); return; }
    setBusy(true);
    try {
      await api.tasks.add(clientId, taskFromTemplate(t, today, newId()));
      setTitle(""); setNote("");
      load();
      say(`Task given to ${first}`);
    } catch (e) { say(errText(e)); }
    setBusy(false);
  };
  const saveTemplate = async () => {
    const t = { id: newId(), title: title.trim(), note: note.trim(), dueInDays: due };
    if (taskProblem(t)) { say(taskProblem(t)!); return; }
    try { const next = [...templates, t]; await api.templates.save(next); setTemplates(next); say("Saved as a template"); } catch (e) { say(errText(e)); }
  };
  const removeTemplate = async (id: string) => {
    try { const next = templates.filter((x) => x.id !== id); await api.templates.save(next); setTemplates(next); } catch (e) { say(errText(e)); }
  };
  return (
    <>
      <div className="kpis">
        <div className="kpi"><b className="num">{counts.open}</b><small>To do</small></div>
        <div className="kpi"><b className="num" style={counts.late ? { color: "var(--crit)" } : undefined}>{counts.late}</b><small>Late</small></div>
        <div className="kpi"><b className="num">{counts.done}</b><small>Done</small></div>
      </div>
      <section className="card stack">
        <h2 className="h2">Give {first} a task</h2>
        <div className="tiny">One-off to-dos with a date. {first} ticks them on Today. For daily ones, use Habits.</div>
        {templates.length > 0 && <div className="chips" style={{ flexWrap: "wrap" }} aria-label="Your templates">
          {templates.map((t) => <span key={t.id} className="chip tk-tpl"><button className="link" onClick={() => void give(t)} disabled={busy}>+ {t.title}</button><button className="link" aria-label={`Delete template ${t.title}`} onClick={() => void removeTemplate(t.id)}>×</button></span>)}
        </div>}
        <input className="field" maxLength={TASK_TITLE_MAX} placeholder="Task, e.g. Send your starting photos" aria-label="Task" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="field" maxLength={TASK_NOTE_MAX} placeholder="A short note (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <select className="field" style={{ width: "auto" }} aria-label="Due" value={due ?? ""} onChange={(e) => setDue(e.target.value === "" ? null : Number(e.target.value))}>
            <option value="">No date</option>{[0, 1, 2, 3, 5, 7, 14].map((d) => <option key={d} value={d}>{d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : `Due in ${d} days`}</option>)}
          </select>
          <button className="btn act grow" disabled={busy || !title.trim()} onClick={() => void give({ title, note, dueInDays: due })}>Give task</button>
          <button className="btn ghost" disabled={!title.trim()} onClick={() => void saveTemplate()}>Save as template</button>
        </div>
      </section>
      <section>
        <div className="sect"><h2 className="h2">{first}'s tasks</h2><Label kind="data">Data</Label></div>
        <div className="card flat list">
          {list.length === 0 && <div className="li small">No tasks yet.</div>}
          {sortTasks(list, today).map((t) => (
            <div key={t.id} className="li">
              <span className={`tk-tick ${t.doneAt ? "on" : ""}`} aria-hidden>{t.doneAt && <Icons.check width={14} height={14} />}</span>
              <div className="grow"><div className="h3">{t.title}</div><div className="tiny">{t.source === "journey" ? "From a journey · " : ""}{t.note}</div></div>
              <span className={`tiny tk-due ${taskState(t, today)}`}>{dueLabel(t, today)}</span>
              <button className="iconbtn" aria-label={`Delete ${t.title}`} onClick={() => void api.tasks.remove(t.id).then(load, (e) => say(errText(e)))}>×</button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* ───────────── Custom measures ───────────── */

function useMeasures(clientId: string) {
  const api = useCoaching();
  const [data, setData] = useState<{ measures: CustomMeasure[]; entries: MeasureEntry[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api?.measures.load(clientId).then(setData, (e: Error) => setErr(e.message)); }, [api, clientId]);
  useEffect(load, [load]);
  return { api, data, setData, err, load };
}

function MeasureLine({ m, entries }: { m: CustomMeasure; entries: MeasureEntry[] }) {
  const t = measureTrend(m, entries);
  const s = seriesOf(entries, m.id);
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <div className="grow"><div className="h3">{m.name}</div><div className="tiny">{m.better === "down" ? "Lower is better" : "Higher is better"}</div></div>
        {t && s.length < 2 && <b className="num">{formatMeasure(t.latest.value, m.unit)}</b>}
      </div>
      {s.length > 1 && <Spark data={s.map((e) => e.value)} dates={s.map((e) => e.day)} unit={m.unit} better={m.better} decimals={1} />}
      {s.length > 1 && <EntryList title="Recent entries" data={s.map((e) => e.value)} dates={s.map((e) => e.day)} unit={m.unit} better={m.better} decimals={1} limit={4} />}
    </>
  );
}

const MEASURE_TINTS = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--act)", "var(--gold)"];
const MEASURE_ICON = (name: string): IconName => /heart|hr|pulse/i.test(name) ? "heart" : /run|km|mile|row|swim|bike/i.test(name) ? "run" : /sleep/i.test(name) ? "sleep" : /step/i.test(name) ? "walk" : "pulse";

/**
 * Client Progress: the measures the coach chose, as one status row each (latest value, little line, better or worse).
 * Tapping a row opens its full chart, entries and the box to log today's value. Hidden when there are none.
 */
export function ProgressMeasures({ coachName, say }: { coachName: string; say?: (m: string) => void }) {
  const { api, data, setData } = useMeasures("me");
  const [val, setVal] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  if (!api || !data || !data.measures.length) return null;
  const today = localDate(new Date());
  const opened = data.measures.find((m) => m.id === openId) ?? null;
  const log = async (m: CustomMeasure) => {
    const value = Number(val.replace(",", "."));
    try {
      await api.measures.log("me", { measureId: m.id, day: today, value });
      setData({ ...data, entries: [...data.entries.filter((e) => !(e.measureId === m.id && e.day === today)), { measureId: m.id, day: today, value }] });
      setVal("");
      say?.(`Logged · ${coachName} can see it`);
    } catch (e) { say?.(errText(e)); }
  };
  return (
    <section aria-label="Your measures">
      <MetricRows title="Your measures" aside={<span className="tiny">Set by {coachName} · tap to log</span>}>
        {data.measures.map((m, i) => {
          const t = measureTrend(m, data.entries);
          const s = seriesOf(data.entries, m.id);
          const ch = t?.change;
          return (
            <MetricRow
              key={m.id}
              icon={MEASURE_ICON(m.name)}
              tint={MEASURE_TINTS[i % MEASURE_TINTS.length]!}
              value={t ? String(Math.round(t.latest.value * 10) / 10) : "–"}
              unit={m.unit ? ` ${m.unit}` : undefined}
              label={m.name}
              chart={s.length > 1 ? { kind: "line", values: s.slice(-8).map((e) => e.value) } : undefined}
              status={!t ? { tone: "neutral", label: "Log first" } : ch == null || ch === 0 ? { tone: "neutral", label: "Steady" } : { tone: t.good ? "good" : "behind", label: `${ch > 0 ? "+" : ""}${ch}` }}
              onOpen={() => { setVal(""); setOpenId(m.id); }}
            />
          );
        })}
      </MetricRows>
      {opened && (
        <Sheet onClose={() => setOpenId(null)} label={opened.name}>
          <MeasureLine m={opened} entries={data.entries} />
          <div className="row" style={{ gap: 8 }}>
            <input className="field num grow" inputMode="decimal" placeholder={`Today's ${opened.name.toLowerCase()}${opened.unit ? ` (${opened.unit})` : ""}`} aria-label={`Log ${opened.name}`} value={val} onChange={(e) => setVal(e.target.value)} />
            <button className="btn act" disabled={!val.trim()} onClick={() => void log(opened)}>Log</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

/** Coach: choose which extra measures a client tracks, and see their lines. */
export function CoachMeasuresTab({ clientId, clientName, say }: { clientId: string; clientName: string; say: (m: string) => void }) {
  const { api, data, err, load } = useMeasures(clientId);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [better, setBetter] = useState<"up" | "down">("up");
  const first = clientName.split(" ")[0] ?? clientName;
  if (!api) return <div className="card small">Measures aren't available here.</div>;
  if (err) return <div className="card small">{err}</div>;
  if (!data) return <div className="card small">Loading…</div>;
  const save = async (list: CustomMeasure[], msg: string) => {
    try { await api.measures.setMeasures(clientId, list); load(); say(msg); } catch (e) { say(errText(e)); }
  };
  const add = (m: Omit<CustomMeasure, "id">) => {
    const p = measureProblem(m);
    if (p) { say(p); return; }
    if (data.measures.length >= MEASURES_MAX) { say(`Up to ${MEASURES_MAX} measures`); return; }
    void save([...data.measures, { ...m, name: m.name.trim(), unit: m.unit.trim(), id: newId() }], `${first} can log ${m.name.trim()} on Progress`);
    setName(""); setUnit("");
  };
  const unused = MEASURE_STARTERS.filter((s) => !data.measures.some((m) => m.name === s.name));
  return (
    <>
      <div className="tiny">Beyond weight and the body measurements in check-ins. {first} logs these on Progress; you see the same line.</div>
      {data.measures.map((m) => (
        <div key={m.id} className="card stack">
          <MeasureLine m={m} entries={data.entries} />
          <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => void save(data.measures.filter((x) => x.id !== m.id), `${m.name} removed`)}>Remove</button>
        </div>
      ))}
      <section className="card stack">
        <h2 className="h2">Add a measure</h2>
        {unused.length > 0 && <div className="chips" style={{ flexWrap: "wrap" }}>{unused.map((s) => <button key={s.name} className="chip" onClick={() => add(s)}>+ {s.name}</button>)}</div>}
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <input className="field grow" maxLength={MEASURE_NAME_MAX} placeholder="Your own, e.g. Waist at the navel" aria-label="Measure name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="field" style={{ width: 90 }} maxLength={MEASURE_UNIT_MAX} placeholder="Unit" aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
        </div>
        <div className="chips" role="radiogroup" aria-label="Progress is">
          {(["up", "down"] as const).map((b) => <button key={b} role="radio" aria-checked={better === b} className={`chip ${better === b ? "on" : ""}`} onClick={() => setBetter(b)}>{b === "up" ? "Higher is better" : "Lower is better"}</button>)}
        </div>
        <button className="btn act" disabled={!name.trim()} onClick={() => add({ name, unit, better })}>Add measure</button>
      </section>
    </>
  );
}

/* ───────────── Session shelf ───────────── */

/** Coach (Builder): put the open day on the shelf, and manage what's there. */
export function ShelfSheet({ onClose, say }: { onClose: () => void; say: (m: string) => void }) {
  const api = useCoaching();
  const store = useStore();
  const [list, setList] = useState<ShelfSession[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const day = store.get().workout;
  const [title, setTitle] = useState(day.name);
  const [note, setNote] = useState("");
  useEffect(() => { api?.shelf.list().then(setList, (e: Error) => setErr(e.message)); }, [api]);
  const save = async (next: ShelfSession[], msg: string) => {
    if (!api) return;
    try { await api.shelf.save(next); setList(next); say(msg); } catch (e) { say(errText(e)); }
  };
  return (
    <Sheet label="Session shelf" onClose={onClose}>
      <div className="stack">
        <div className="sect" style={{ margin: 0 }}><h2 className="h2">Session shelf</h2><button className="iconbtn" onClick={onClose}>Close</button></div>
        <div className="tiny">Extra sessions your clients may pick on a day with nothing planned: travel days, a short core finisher, recovery. You write them; they can't change them. Hide the shelf from anyone in their profile, under About.</div>
        {!api ? <div className="card small">Not available here.</div> : err ? <div className="card small">{err}</div> : !list ? <div className="card small">Loading…</div> : (
          <>
            <section className="card stack">
              <div className="h3">Put “{day.name}” on the shelf</div>
              <input className="field" maxLength={SHELF_TITLE_MAX} aria-label="Name on the shelf" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className="field" maxLength={SHELF_NOTE_MAX} placeholder="One line for clients, e.g. No kit, for travel days" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn act" disabled={!day.items.length || list.length >= SHELF_MAX || !title.trim()} onClick={() => void save([shelfFromDay(day, newId(), title, note), ...list], `“${title.trim()}” is on the shelf`)}>{day.items.length ? "Add to shelf" : "This day has no exercises yet"}</button>
            </section>
            <div className="card flat list">
              {list.length === 0 && <div className="li small">Nothing on the shelf yet.</div>}
              {list.map((s) => (
                <div key={s.id} className="li">
                  <div className="grow"><div className="h3">{s.title}</div><div className="tiny">{shelfMeta(s)}{s.note ? ` · ${s.note}` : ""}</div></div>
                  <button className="iconbtn" aria-label={`Take ${s.title} off the shelf`} onClick={() => void save(list.filter((x) => x.id !== s.id), `“${s.title}” taken off`)}>×</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Client Train: the coach's extra sessions. Hidden when the shelf is empty. */
export function ShelfList({ coachName, onStart }: { coachName: string; onStart: (w: Workout) => void }) {
  const api = useCoaching();
  const [list, setList] = useState<ShelfSession[]>([]);
  useEffect(() => { api?.shelf.list().then(setList, () => setList([])); }, [api]);
  if (!list.length) return null;
  return (
    <section aria-label={`Extra sessions from ${coachName}`}>
      <div className="sect"><h2 className="h2">Extra sessions</h2><span className="tiny">From {coachName}, for free days</span></div>
      <div className="sh-row">
        {list.map((s) => (
          <article key={s.id} className="sh-card">
            <HeroBackdrop art={HERO_IMAGES[shelfCover(s)]} word={null} />
            <div className="sh-body">
              <div className="h3">{s.title}</div>
              <div className="tiny">{shelfMeta(s)}{s.note ? ` · ${s.note}` : ""}</div>
              <button className="btn act sm" onClick={() => onStart(s.workout)}><Icons.play width={14} height={14} /> Start</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
