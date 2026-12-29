import { FeatureSwitches } from "./FeatureSwitches";
import { DEMO_FEATURES_CLIENT, demoFeatures } from "../../data/features";
import { ProfileSwipe, ProfileTabs } from "./ProfileTabs";
import { AskAi } from "./AskAi";
import { CLIENTS, DEMO_CLIENT_ID, exerciseFor, firstName, formatRest, type TrainingMode } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { AreaHeader, Avatar, BackLink, Bar, ClientTable, Icons, Label, MetricRow, MetricRows, Spark, SwipeRow, Tint, riskColor, useUnits } from "@apex/ui";
import { useState, lazy } from "react";
import { useViewScroll } from "../../app/useViewScroll";
import { useStore } from "../../data/StoreContext";
import { ClientCheckIns } from "./CheckIns";
import { ClientReport } from "./Report";
import { CoachHabits, CoachNutritionPanel, IntakeView } from "./Lifestyle";
import { ClientFormChecks } from "./FormChecks";
import { ClientAssessments } from "./Assessments";
import { ClientGoals } from "./Goals";
import { ClientNotes, TagFilter, TagList, useClientTags } from "./ClientNotes";
import { BulkActions } from "./BulkActions";
import { clientTableRows, hasTag, type SortDir, type TableSortKey } from "@apex/core";
import { useMemo } from "react";
import { demoRosterHealth } from "../../data/health";
import { ClientHealthPanel } from "./ClientHealth";
import { CoachCardio, CoachRecovery } from "./CoachCardio";
import { InviteShare } from "./InviteShare";
import { CoachMeasuresTab, CoachTasksTab } from "../../app/CoachingParts";
import { WeeklyLoadView, useLoadWeeks } from "../../app/WeeklyLoadView";
import { adherenceStatus, clientAsks, loadSpike } from "@apex/core";

const DEMO_FEATURES = demoFeatures();

/* Loaded when first opened, so the app starts faster. */
const Transfer = lazy(() => import("./Transfer").then((m) => ({ default: m.Transfer })));
const ClientSessions = lazy(() => import("./Sessions").then((m) => ({ default: m.ClientSessions })));
const OneToOneTab = lazy(() => import("./OneToOne").then((m) => ({ default: m.OneToOneTab })));

type Segment = "All" | "Needs attention" | TrainingMode;
const SEGMENTS: Segment[] = ["All", "Needs attention", "Online", "Hybrid", "In person"];
type ProfileTab = "Overview" | "Programme" | "Report" | "Check-ins" | "Assessment" | "Form checks" | "Goals" | "Habits" | "Nutrition" | "Recovery" | "About" | "Notes" | "In person" | "Sessions" | "Tasks" | "Measures" | "Load";

/** The tabs on a sample client's profile: the demo client has every tab, the others the basics. */
const profileTabs = (id: number) => (id === DEMO_CLIENT_ID ? (["Overview", "In person", "Sessions", "Load", "Programme", "Report", "Check-ins", "Assessment", "Form checks", "Measures", "Goals", "Habits", "Tasks", "Nutrition", "Recovery", "About", "Notes"] as const) : (["Overview", "In person", "Sessions", "Load", "Programme", "Check-ins", "Tasks", "Notes"] as const));

const CHECK_INS = [
  { date: "Sat 18 Oct", weight: "62.6 kg", stats: "Energy 4/5 · sleep 7 h", note: "Hip a little tight after RDLs" },
  { date: "Sat 11 Oct", weight: "62.9 kg", stats: "Energy 3/5 · sleep 6 h", note: "Busy week at work" },
  { date: "Sat 4 Oct", weight: "63.1 kg", stats: "Energy 4/5 · sleep 7.5 h", note: "Loving the new programme" },
];

interface Props {
  id: number | null;
  setId: (id: number | null) => void;
  say: (m: string) => void;
  goBuild: () => void;
  /** Open the profile on this tab (from the Brief). */
  startTab?: string;
}

export function Clients({ id, setId, say, goBuild, startTab }: Props) {
  const [q, setQ] = useState("");
  const [seg, setSeg] = useState<Segment>("All");
  const [transfer, setTransfer] = useState(false);
  const [demoInvite, setDemoInvite] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const { tags, reload: reloadTags } = useClientTags();
  const [sort, setSort] = useState<{ key: TableSortKey; dir: SortDir }>({ key: "need", dir: "asc" });
  const roster = useMemo(() => demoRosterHealth(), []);
  useViewScroll(transfer ? "transfer" : CLIENTS.some((x) => x.id === id) ? id : null);
  if (transfer) return <div className="cl-profile"><Transfer say={say} onBack={() => setTransfer(false)} /></div>;
  const c = CLIENTS.find((x) => x.id === id);
  if (c) return <div className="cl-profile"><ClientProfile clientId={c.id} startTab={startTab} onBack={() => { setId(null); void reloadTags(); }} say={say} goBuild={goBuild} /></div>;

  const list = CLIENTS.filter(
    (x) => (seg === "All" || (seg === "Needs attention" ? x.risk !== "low" : x.mode === seg)) && x.name.toLowerCase().includes(q.toLowerCase()) && (!tag || hasTag(tags[String(x.id)], tag)),
  );
  const shown = new Set(list.map((x) => String(x.id)));
  const tableRows = clientTableRows(roster.filter((r) => shown.has(r.client.id)), { daysSince: (x) => daysFromLabel(x.lastSeen), feePence: (x) => x.monthlyRevenue * 100 });
  return (
    <div className="full stack" style={{ gap: 18 }}>
      <AreaHeader icon="clients" eyebrow="Clients" title={`${CLIENTS.length} active`} stats={[
        { value: CLIENTS.filter((x) => x.risk !== "low").length, label: "Need you", tone: "var(--crit)" },
        { value: `${Math.round(CLIENTS.reduce((n, x) => n + x.adherence, 0) / Math.max(CLIENTS.length, 1))}%`, label: "Avg adherence" },
        { value: `£${CLIENTS.reduce((n, x) => n + x.monthlyRevenue, 0).toLocaleString("en-GB")}`, label: "A month" },
      ]} />
      <input id="clientsearch" className="field" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">{SEGMENTS.map((s) => <button key={s} className={`chip ${seg === s ? "on" : ""}`} onClick={() => setSeg(s)}>{s}</button>)}</div>
      <TagFilter tags={tags} value={tag} onChange={setTag} />
      {list.length > 1 && <button className="btn ghost sm bulk-open" onClick={() => setBulk(true)}>Message, programme or tag several ({list.length} shown)</button>}
      {bulk && <BulkActions clients={list.map((x) => ({ id: String(x.id), name: x.name }))} say={say} onClose={() => setBulk(false)} onDone={() => void reloadTags()} />}
      <div className="cl-desk">
        <ClientTable rows={tableRows} sort={sort.key} dir={sort.dir} onSort={(key, dir) => setSort({ key, dir })} onOpen={(cid) => setId(Number(cid))} below={(r) => <TagList tags={tags[r.id]} />} />
        <div className="tiny" style={{ marginTop: 8 }}>Health and its parts are worked out from the last two weeks (Insight). Click a column to sort, or a client to open them.</div>
      </div>
      <div className="card flat list cl-phone">
        {list.length === 0 && <div className="li"><div className="small">No clients match. Clear the search or pick another segment.</div></div>}
        {list.map((x) => (
          <SwipeRow key={x.id} right={{ label: "Message", tone: "var(--act)", icon: <Icons.chat />, onAct: () => say(`Message thread opened with ${firstName(x.name)}`) }}>
          <button className="li" onClick={() => setId(x.id)}>
            <Avatar initials={x.initials} tone={riskColor(x.risk)} />
            <div className="grow">
              <div className="h3">{x.name}</div>
              <div className="small">{x.plan} · {x.mode}</div>
              <TagList tags={tags[String(x.id)]} />
              <div style={{ marginTop: 6 }}><Bar pct={x.adherence} color={riskColor(x.risk)} /></div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="num" style={{ fontWeight: 700, color: riskColor(x.risk) }}>{x.adherence}%</div>
              <div className="tiny">{x.lastSeen}</div>
            </div>
          </button>
          </SwipeRow>
        ))}
      </div>
      <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => setDemoInvite(true)}>+ Invite a client</button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => setTransfer(true)}>Import or export</button>
      </div>
      {demoInvite && <InviteShare link={`${location.origin}/client/?invite=demo-invite`} say={say} />}
    </div>
  );
}

/** The sample clients' "Today" / "Yesterday" / "4 days ago" as whole days. */
function daysFromLabel(label: string): number | null {
  const l = label.toLowerCase();
  if (l === "today") return 0;
  if (l === "yesterday") return 1;
  const m = /^(\d+) days? ago$/.exec(l);
  return m ? Number(m[1]) : null;
}

function ClientProfile({ clientId, startTab, onBack, say, goBuild }: { clientId: number; startTab?: string; onBack: () => void; say: (m: string) => void; goBuild: () => void }) {
  const u = useUnits();
  const store = useStore();
  const { workout } = useApexState(store);
  const [tab, setTab] = useState<ProfileTab>(() => (profileTabs(clientId) as readonly string[]).includes(startTab ?? "") ? (startTab as ProfileTab) : "Overview");
  const spike = loadSpike(useLoadWeeks());
  const c = CLIENTS.find((x) => x.id === clientId);
  const health = useMemo(() => demoRosterHealth().find((r) => r.client.id === String(clientId)) ?? null, [clientId]);
  if (!c) return null;
  return (
    <>
      <BackLink onClick={onBack}>All clients</BackLink>
      <Tint tint={riskColor(c.risk)} className="pf-head">
        <div className="row">
          <Avatar initials={c.initials} size={56} tone={riskColor(c.risk)} />
          <div className="grow"><h1 className="h1" style={{ fontSize: 22 }}>{c.name}</h1><div className="small">{c.plan} · {c.mode} · last seen {c.lastSeen.toLowerCase()}</div></div>
          <AskAi asks={(d) => clientAsks(c.name, d)} about={c.name} say={say} compact />
        </div>
      </Tint>
      <ProfileTabs tabs={profileTabs(c.id)} tab={tab} setTab={setTab} badge={(t) => (t === "Load" && c.id === DEMO_CLIENT_ID && spike ? "Spike" : null)} />
      <ProfileSwipe tabs={profileTabs(c.id)} tab={tab} setTab={setTab}>

      {tab === "Overview" && (
        <>
          <MetricRows>
            <MetricRow icon="check" tint={riskColor(c.risk)} value={c.adherence} unit="%" label="Adherence, last 4 weeks" chart={{ kind: "ring", pct: c.adherence }} status={adherenceStatus(c.adherence)} onOpen={() => setTab("Load")} />
            <MetricRow icon="pulse" tint="var(--viz-1)" value={u.w(c.weightKg)} unit={` ${u.weight}`} label="Body weight" onOpen={(profileTabs(c.id) as readonly string[]).includes("Measures") ? () => setTab("Measures" as ProfileTab) : undefined} />
            <MetricRow icon="flame" tint="var(--viz-2)" value={c.streak} unit=" days" label="Training streak" status={c.streak >= 7 ? { tone: "good", label: "Hot" } : c.streak > 0 ? { tone: "mixed", label: "Building" } : { tone: "behind", label: "Stopped" }} />
          </MetricRows>
          {health && <ClientHealthPanel health={health.health} trend={health.trend} />}
          <Tint tint="var(--viz-3)">
            <div className="tn-head"><span className="tn-ico"><Icons.trophy /></span><h3 className="h3">Squat e1RM, 8 weeks</h3><Label kind="data">Data</Label></div>
            <Spark data={[88, 90, 91, 94, 94, 97, 99, 101].map((kg) => u.w(kg))} unit={u.weight} better="up" pbFlags />
          </Tint>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="btn act" style={{ flex: 1 }} onClick={() => say(`Message thread opened with ${firstName(c.name)}`)}>Message</button>
            <button className="btn ghost" style={{ flex: 1 }} onClick={goBuild}>Edit programme</button>
          </div>
        </>
      )}

      {tab === "Programme" && (
        <div className="card flat list pf-prog">
          {workout.items.map((it) => (
            <div key={it.key} className="ex">
              <span className="grp">{it.group}</span>
              <div className="grow"><div className="h3">{exerciseFor(it).name}</div><div className="small num">{it.sets}×{it.reps}{it.kg ? ` · ${u.fw(it.kg)}` : ""} · RPE {it.rpe}</div></div>
              <span className="tiny num">{it.restSeconds ? formatRest(it.restSeconds) : "→"}</span>
            </div>
          ))}
        </div>
      )}

      {tab === "Report" && c.id === DEMO_CLIENT_ID && <ClientReport clientName={c.name} say={say} />}
      {tab === "Check-ins" && c.id === DEMO_CLIENT_ID && <ClientCheckIns clientName={c.name} say={say} />}
      {tab === "Assessment" && <ClientAssessments clientName={c.name} say={say} />}
      {tab === "Form checks" && <ClientFormChecks clientName={c.name} say={say} />}
      {tab === "Goals" && <ClientGoals clientName={c.name} say={say} />}
      {tab === "Habits" && <CoachHabits clientName={c.name} say={say} />}
      {tab === "Nutrition" && <CoachNutritionPanel clientName={c.name} say={say} />}
      {tab === "Recovery" && <RecoveryTab name={c.name} />}
      {tab === "Load" && <WeeklyLoadView client={c.name} />}
      {tab === "Tasks" && <CoachTasksTab clientId={String(c.id)} clientName={c.name} say={say} />}
      {tab === "Measures" && <CoachMeasuresTab clientId={String(c.id)} clientName={c.name} say={say} />}
      {tab === "About" && <><IntakeView clientName={c.name} /><FeatureSwitches api={DEMO_FEATURES} clientId={c.id === DEMO_CLIENT_ID ? DEMO_FEATURES_CLIENT : String(c.id)} clientName={c.name} say={say} /></>}
      {tab === "Notes" && <ClientNotes clientId={String(c.id)} clientName={c.name} say={say} />}
      {tab === "Sessions" && <ClientSessions clientId={`demo-${c.name.split(" ")[0]!.toLowerCase()}`} name={c.name} say={say} />}
      {tab === "In person" && <OneToOneTab clientId={String(c.id)} clientName={c.name} canRun={c.id === DEMO_CLIENT_ID} whyNot={`In the demo you can run a session with ${CLIENTS.find((x) => x.id === DEMO_CLIENT_ID)?.name ?? "the sample client"}, whose app you can open too. Notes and in-person checks work for everyone.`} say={say} />}
      {tab === "Check-ins" && c.id !== DEMO_CLIENT_ID && (
        <div className="card flat list">
          {CHECK_INS.map((r) => (
            <div key={r.date} className="li"><div className="grow"><div className="h3">{r.date} · <span className="num">{u.kt(r.weight)}</span></div><div className="small">{r.stats}</div><div className="tiny">“{r.note}”</div></div></div>
          ))}
          <div style={{ padding: 12 }}>
            <div className="row" style={{ alignItems: "flex-start" }}>
              <Label kind="ai">AI summary</Label>
              <span className="small">Weight down {u.fw(0.5)} over 3 weeks, energy steady, one mention of hip tightness. Suggest asking about the hip before progressing RDLs.</span>
            </div>
          </div>
        </div>
      )}
      </ProfileSwipe>
    </>
  );
}

/** Sleep, readiness and cardio from the client's connected watch and logged runs, moved here from the Brief. */
export function RecoveryTab({ name }: { name: string }) {
  return (
    <>
      <CoachRecovery />
      <CoachCardio />
      <div className="tiny">From {firstName(name)}'s connected watch and the runs, rides and swims they log. Nothing here yet? It fills in once they connect a watch or log cardio.</div>
    </>
  );
}
