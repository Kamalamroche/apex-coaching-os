import { FeatureSwitches } from "./FeatureSwitches";
import { liveFeatures } from "../../data/features";
import { ProfileSwipe, ProfileTabs } from "./ProfileTabs";
import { AskAi } from "./AskAi";
import { BulkActions } from "./BulkActions";
import { CoachMeasuresTab, CoachTasksTab } from "../../app/CoachingParts";
import { exerciseFor, formatRest } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { AreaHeader, Avatar, BackLink, ClientTable, Tint, useUnits } from "@apex/ui";
import { useEffect, useMemo, useState, lazy } from "react";
import { useViewScroll } from "../../app/useViewScroll";
import { clientTableRows, type SortDir, type TableSortKey } from "@apex/core";
import { loadClientFees } from "../../data/business";
import { useStoreStatus } from "../../app/AppContext";
import { createInviteLink } from "../../data/coach";
import { InviteShare } from "./InviteShare";
import { useStore } from "../../data/StoreContext";
import type { CoachLiveProps } from "../CoachApp";
import { ClientCheckIns } from "./CheckIns";
import { CoachHabits, CoachNutritionPanel, IntakeView } from "./Lifestyle";
import { ClientFormChecks } from "./FormChecks";
import { ClientAssessments } from "./Assessments";
import { ClientGoals } from "./Goals";
import { ClientNotes, TagFilter, TagList, useClientTags } from "./ClientNotes";
import { hasTag } from "@apex/core";
import { useFormChecks } from "../../data/FormCheckContext";
import { useAssessments } from "../../data/AssessmentContext";
import { awaitingReview } from "@apex/core";
import { useLifestyle } from "../../data/LifestyleContext";
import { ClientReport } from "./Report";
import { HealthBadge, HealthTrend } from "@apex/ui";
import type { Health } from "@apex/core";
import { useRosterHealth } from "../../data/health";
import { ClientHealthPanel } from "./ClientHealth";
import { RecoveryTab } from "./Clients";
import { WeeklyLoadView, useLoadWeeks } from "../../app/WeeklyLoadView";
import { clientAsks, loadSpike, pounds, rosterSummary, type RosterRow } from "@apex/core";

/* Loaded when first opened, so the app starts faster. */
const Transfer = lazy(() => import("./Transfer").then((m) => ({ default: m.Transfer })));
const ClientSessions = lazy(() => import("./Sessions").then((m) => ({ default: m.ClientSessions })));
const OneToOneTab = lazy(() => import("./OneToOne").then((m) => ({ default: m.OneToOneTab })));

const initials = (name: string) => name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
const ago = (iso: string | null) => {
  if (!iso) return "No sessions yet";
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return days <= 0 ? "Trained today" : days === 1 ? "Trained yesterday" : `Trained ${days} days ago`;
};

/** The live Clients header numbers, in the same three slots as the demo's: needs you, average health, a month. */
function rosterStats(health: RosterRow<unknown>[] | null, fees: Map<string, number>): { value: string | number; label: string; tone?: string }[] {
  const r = rosterSummary(health, fees.values());
  return [
    { value: r.needYou ?? "…", label: "Need you", tone: r.needYou ? "var(--crit)" : undefined },
    { value: r.avg ?? "–", label: "Avg health" },
    { value: fees.size ? pounds(r.monthPence) : "–", label: "A month" },
  ];
}

/** The coach's real clients, invite links, and the selected client's program. */
export function LiveClients({ live, say, goBuild, initialOpen = null, startTab }: { live: CoachLiveProps; say: (m: string) => void; goBuild: () => void; initialOpen?: string | null; startTab?: string }) {
  const [bulk, setBulk] = useState(false);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [order, setOrder] = useState<"need" | "newest">("need");
  const [link, setLink] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [transfer, setTransfer] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const { tags, reload: reloadTags } = useClientTags();
  const clients = live.clients;
  const health = useRosterHealth(live.db, live.coachId, clients);
  const healthOf = new Map((health ?? []).map((r) => [r.client.id, r]));
  const [sort, setSort] = useState<{ key: TableSortKey; dir: SortDir }>({ key: "need", dir: "asc" });
  const [fees, setFees] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    let on = true;
    loadClientFees(live.db, live.coachId).then((f) => { if (on) setFees(f); }, (e: unknown) => console.error("Couldn't load fees", e));
    return () => { on = false; };
  }, [live.db, live.coachId, clients?.length]);

  useViewScroll(transfer ? "transfer" : clients?.some((c) => c.id === open) ? open : null);

  const invite = async () => {
    try {
      const url = await createInviteLink(live.db, live.coachId);
      setLink(url);
      try { await navigator.clipboard.writeText(url); say("Invite link copied"); } catch { say("Invite link ready"); }
    } catch (e) {
      say(e instanceof Error ? e.message : "Couldn't create an invite");
    }
  };

  if (transfer) return <div className="cl-profile"><Transfer live={live} say={say} onBack={() => setTransfer(false)} /></div>;
  const selected = clients?.find((c) => c.id === open);
  if (selected) {
    return <div className="cl-profile"><LiveProfile live={live} startTab={selected.id === initialOpen ? startTab : undefined} health={healthOf.get(selected.id) ?? null} clientId={selected.id} name={selected.name} mode={selected.mode} lastSession={selected.lastSession} onBack={() => { setOpen(null); void reloadTags(); }} goBuild={goBuild} say={say} /></div>;
  }

  const rank = new Map((health ?? []).map((r, i) => [r.client.id, i]));
  const list = (clients ?? [])
    .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) && (!tag || hasTag(tags[c.id], tag)))
    .sort((a, b) => (order === "need" && health ? (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999) : 0));
  const openRow = (id: string) => { live.setActiveClientId(id); setOpen(id); };
  const shown = new Set(list.map((c) => c.id));
  const tableRows = clientTableRows((health ?? []).filter((r) => shown.has(r.client.id)), { lastSession: (c) => c.lastSession, feePence: (c) => fees.get(c.id) ?? null });
  return (
    <div className="full stack" style={{ gap: 18 }}>
      <AreaHeader icon="clients" eyebrow="Clients" title={clients ? `${clients.length} active` : "Loading…"} stats={clients && clients.length > 0 ? rosterStats(health, fees) : undefined} />
      {clients && clients.length > 0 && <input id="clientsearch" className="field" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />}
      <TagFilter tags={tags} value={tag} onChange={setTag} />
      {list.length > 1 && <button className="btn ghost sm bulk-open" onClick={() => setBulk(true)}>Message, programme or tag several ({list.length} shown)</button>}
      {bulk && <BulkActions clients={list.map((c) => ({ id: c.id, name: c.name }))} live={live} say={say} onClose={() => setBulk(false)} onDone={() => void reloadTags()} />}
      {clients && clients.length > 1 && (
        <div className="chips" role="tablist" aria-label="Order">
          <button role="tab" aria-selected={order === "need"} className={`chip ${order === "need" ? "on" : ""}`} onClick={() => setOrder("need")}>Needs you first</button>
          <button role="tab" aria-selected={order === "newest"} className={`chip ${order === "newest" ? "on" : ""}`} onClick={() => setOrder("newest")}>Newest</button>
        </div>
      )}
      {clients && clients.length > 0 && (
        <div className="cl-desk">
          {health ? (
            <ClientTable rows={tableRows} sort={sort.key} dir={sort.dir} onSort={(key, dir) => setSort({ key, dir })} onOpen={openRow} fees={fees.size > 0} below={(r) => <TagList tags={tags[r.id]} />} />
          ) : <div className="card small">Working out each client's health…</div>}
          <div className="tiny" style={{ marginTop: 8 }}>Health and its parts come from the last two weeks of training, check-ins, habits, food logging and messages (Insight). Only you see them. Click a column to sort, or a client to open them.{fees.size === 0 ? " Set fees on Business to see them here." : ""}</div>
        </div>
      )}
      <div className={`card flat list ${clients && clients.length > 0 ? "cl-phone" : ""}`}>
        {clients?.length === 0 && <div className="li"><div className="small">No clients yet. Create an invite link and send it to your first client, or import the clients you already coach.</div></div>}
        {list.map((c) => (
          <button key={c.id} className="li" onClick={() => openRow(c.id)}>
            <Avatar initials={initials(c.name)} tone={c.id === live.activeClientId ? "var(--act)" : undefined} />
            <div className="grow"><div className="h3">{c.name}</div><div className="small">{c.mode} · {ago(c.lastSession)}</div><TagList tags={tags[c.id]} /></div>
            {healthOf.get(c.id) && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><HealthTrend trend={healthOf.get(c.id)!.trend} /><HealthBadge score={healthOf.get(c.id)!.health.score} band={healthOf.get(c.id)!.health.band} size={36} /></span>}
            <span className="tiny">›</span>
          </button>
        ))}
      </div>
      <button className="btn act block" onClick={() => void invite()}>+ Invite a client</button>
      <button className="btn ghost block" onClick={() => setTransfer(true)}>Import or export</button>
      {link && <InviteShare link={link} onRefresh={live.refreshClients} say={say} />}
    </div>
  );
}

const LIVE_TABS = ["Programme", "In person", "Sessions", "Load", "Health", "Report", "Check-ins", "Assessment", "Form checks", "Measures", "Goals", "Habits", "Tasks", "Nutrition", "Recovery", "About", "Notes"] as const;
type LiveTab = (typeof LIVE_TABS)[number];

function LiveProfile({ live, startTab, health, clientId, name, mode, lastSession, onBack, goBuild, say }: { live: CoachLiveProps; startTab?: string; health: { health: Health; trend: number | null } | null; clientId: string; name: string; mode: string; lastSession: string | null; onBack: () => void; goBuild: () => void; say: (m: string) => void }) {
  const u = useUnits();
  const store = useStore();
  const { workout, progress } = useApexState(store);
  const { status } = useStoreStatus();
  const [tab, setTab] = useState<LiveTab>(() => ((LIVE_TABS as readonly string[]).includes(startTab ?? "") ? (startTab as LiveTab) : "Programme"));
  const unreviewed = progress.checkIns.filter((c) => !c.reviewedAt).length;
  const life = useLifestyle();
  const newVideos = awaitingReview(useFormChecks().checks).length;
  const newAssess = useAssessments().list.filter((a) => a.status === "submitted").length;
  const features = useMemo(() => liveFeatures(live.db, live.coachId), [live.db, live.coachId]);
  const spike = loadSpike(useLoadWeeks());
  const flags = life.intake ? Object.values(life.intake.answers.health).filter(Boolean).length : 0;
  return (
    <>
      <BackLink onClick={onBack}>All clients</BackLink>
      <Tint tint="var(--act)" className="pf-head">
        <div className="row">
          <Avatar initials={initials(name)} size={56} tone="var(--act)" />
          <div className="grow"><h1 className="h1" style={{ fontSize: 22 }}>{name}</h1><div className="small">{mode} · {ago(lastSession).toLowerCase()}</div></div>
          <AskAi live={live} asks={(d) => clientAsks(name, d)} about={name} say={say} compact />
        </div>
      </Tint>
      <ProfileTabs tabs={LIVE_TABS} tab={tab} setTab={setTab} badge={(t) => (t === "Load" && spike ? "Spike" : t === "Check-ins" && unreviewed ? `${unreviewed} new` : t === "About" && flags ? `${flags} health` : t === "Form checks" && newVideos ? `${newVideos} new` : t === "Assessment" && newAssess ? `${newAssess} new` : null)} />
      <ProfileSwipe tabs={LIVE_TABS} tab={tab} setTab={setTab}>
      {tab === "Health" && (health ? <ClientHealthPanel health={health.health} trend={health.trend} /> : <div className="card small">Working out {name.split(" ")[0]}'s health score…</div>)}
      {tab === "Report" && <ClientReport clientName={name} say={say} />}
      {tab === "Check-ins" && <ClientCheckIns clientName={name} say={say} />}
      {tab === "Assessment" && <ClientAssessments clientName={name} say={say} />}
      {tab === "Form checks" && <ClientFormChecks clientName={name} say={say} />}
      {tab === "Goals" && <ClientGoals clientName={name} say={say} />}
      {tab === "Habits" && <CoachHabits clientName={name} say={say} />}
      {tab === "Nutrition" && <CoachNutritionPanel clientName={name} say={say} />}
      {tab === "Recovery" && <RecoveryTab name={name} />}
      {tab === "Load" && <WeeklyLoadView client={name} />}
      {tab === "Tasks" && <CoachTasksTab clientId={clientId} clientName={name} say={say} />}
      {tab === "Measures" && <CoachMeasuresTab clientId={clientId} clientName={name} say={say} />}
      {tab === "About" && <><IntakeView clientName={name} /><FeatureSwitches api={features} clientId={clientId} clientName={name} say={say} /></>}
      {tab === "Notes" && <ClientNotes clientId={clientId} clientName={name} say={say} />}
      {tab === "Sessions" && <ClientSessions clientId={clientId} name={name} say={say} />}
      {tab === "In person" && (status === "ready" || status === "no-program" ? <OneToOneTab clientId={clientId} clientName={name} canRun={status === "ready"} whyNot={`Give ${name.split(" ")[0]} a programme first, then run it with them here.`} say={say} /> : <div className="card small">Loading…</div>)}
      {tab === "Programme" && <>
      <section>
        <div className="sect"><h2 className="h2">Programme</h2></div>
        {status === "ready" ? (
          <div className="card flat list pf-prog">
            {workout.items.map((it) => (
              <div key={it.key} className="ex">
                <span className="grp">{it.group}</span>
                <div className="grow"><div className="h3">{exerciseFor(it).name}</div><div className="small num">{it.sets}×{it.reps}{it.kg ? ` · ${u.fw(it.kg)}` : ""} · RPE {it.rpe}</div></div>
                <span className="tiny num">{it.restSeconds ? formatRest(it.restSeconds) : "→"}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="card small">{status === "loading" ? "Loading…" : status === "no-program" ? "No programme yet." : "Couldn't load the programme."}</div>
        )}
      </section>
      <button className="btn act block" onClick={() => { if (status === "no-program") void (store as { createProgram?: () => Promise<void> }).createProgram?.(); goBuild(); }}>{status === "no-program" ? "Create programme" : "Edit programme"}</button>
      </>}
      </ProfileSwipe>
    </>
  );
}
