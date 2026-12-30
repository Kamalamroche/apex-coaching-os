import { Icons, QuickFind, Shell, useQuickFindKeys, useT, useToast, type TabDef } from "@apex/ui";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CLIENTS, firstName, parseClientItem, type QuickItem } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppInfo, useStoreStatus } from "../app/AppContext";
import { useStore } from "../data/StoreContext";
import { openedForLeads } from "../data/growth";
import type { CoachLiveInfo } from "./CoachLive";
import { Brief } from "./screens/Brief";
import { Builder } from "./screens/Builder";
import { Business } from "./screens/Business";
import { Clients } from "./screens/Clients";
import { LiveClients } from "./screens/LiveClients";
import { Messages } from "./screens/Messages";
import { CoachNutrition } from "./screens/Nutrition";
import { coachRunLog } from "./runLog";
import { acceptGymInvite, gymInviteNote, useGymApi } from "../data/gym";
import { AccountScreen } from "../app/Privacy";
import { UnitsAndLanguage } from "../app/Settings";
import { useOpenFromNotification } from "../app/PushParts";
import { AreaHeader, BackLink } from "@apex/ui";
import { coachQuickFind } from "./quickFindItems";
import type { MessagesStart } from "./screens/Messages";
import type { BusinessStart } from "./screens/Business";
import type { BuilderStart } from "./screens/Builder";
import { ExerciseLibraryProvider } from "./exerciseLibraryContext";

/* Loaded when first opened, so the app starts faster. */
const CoachGym = lazy(() => import("./screens/CoachGym").then((m) => ({ default: m.CoachGym })));

type Tab = "brief" | "clients" | "chat" | "build" | "food" | "money";
const TABS: TabDef<Tab>[] = [
  { id: "brief", icon: "brief", label: "Brief" },
  { id: "clients", icon: "clients", label: "Clients" },
  { id: "chat", icon: "chat", label: "Messages" },
  { id: "build", icon: "build", label: "Builder" },
  { id: "food", icon: "food", label: "Nutrition" },
  { id: "money", icon: "money", label: "Business" },
];

export type CoachLiveProps = CoachLiveInfo & { db: SupabaseClient; coachId: string };

export function CoachApp({ live }: { live?: CoachLiveProps }) {
  const { signOut } = useAppInfo();
  const { messages } = useApexState(useStore());
  // A dot on Messages while the client has the last word.
  const tabs = TABS.map((t) => (t.id === "chat" ? { ...t, dot: messages.at(-1)?.from === "client" } : t));
  const [tab, setTab] = useState<Tab>(() => (openedForLeads() ? "money" : "brief"));
  const [clientId, setClientId] = useState<number | null>(null);
  // A live client opened from the Brief (health card): Clients opens straight onto their profile.
  const [liveOpen, setLiveOpen] = useState<string | null>(null);
  // The profile tab to open on, when the Brief sends the coach straight to one (e.g. Recovery).
  const [startTab, setStartTab] = useState<string | undefined>(undefined);
  // Bumped when quick find opens a client, so the profile opens on the new tab even if it was already open.
  const [openNonce, setOpenNonce] = useState(0);
  const [account, setAccount] = useState(false);
  // Quick find: one search box for any client, screen or job. `sub` opens a tool inside the tab; `nonce` remounts it so a second jump lands too.
  const [finding, setFinding] = useState(false);
  const [sub, setSub] = useState<{ tab: Tab; to: string; nonce: number } | null>(() => (openedForLeads() ? { tab: "money", to: "grow", nonce: 0 } : null));
  const openFind = useCallback(() => setFinding(true), []);
  useQuickFindKeys(openFind);
  const [gym, setGym] = useState(false);
  const gymApi = useGymApi();
  const [toast, say] = useToast();
  const t = useT();
  useFinishedAlert(say);
  useGymInviteLink(live?.db, () => { setAccount(false); setTab("money"); setGym(true); });
  useOpenFromNotification<Tab>({ chat: "chat", clients: "clients" }, (t) => { setAccount(false); setGym(false); setTab(t); });
  const openClient = (id: number, tab?: string) => { setStartTab(tab); setClientId(id); setTab("clients"); };
  const openLiveClient = (id: string, tab?: string) => { setStartTab(tab); live?.setActiveClientId(id); setLiveOpen(id); setTab("clients"); };
  const goBuild = () => setTab("build");
  const find = useMemo(() => coachQuickFind(
    live ? (live.clients ?? []).map((c) => ({ id: c.id, name: c.name })) : CLIENTS.map((c) => ({ id: String(c.id), name: c.name, hint: `${c.plan} · ${c.mode}` })),
    { gym: !!gymApi, share: (live?.clients?.length ?? 0) > 1 },
  ), [live, gymApi]);
  const onFind = (item: QuickItem) => {
    const person = parseClientItem(item.id);
    if (person) {
      setAccount(false); setGym(false); setSub(null);
      if (live) openLiveClient(person.clientId, person.tab ?? "Programme");
      else openClient(Number(person.clientId), person.tab);
      setOpenNonce((n) => n + 1);
      return;
    }
    const jump = find.jumpFor(item.id);
    if (!jump) return;
    if ("account" in jump) { setGym(false); setAccount(true); return; }
    changeTab(jump.tab);
    if (jump.tab === "money" && jump.sub === "gym") { setGym(true); return; }
    if (jump.tab === "clients") setClientId(null);
    setSub(jump.sub ? { tab: jump.tab, to: jump.sub, nonce: Date.now() } : null);
    window.scrollTo(0, 0);
  };
  const subFor = (t: Tab) => (sub?.tab === t ? sub : null);
  const changeTab = (t: Tab) => { setAccount(false); setGym(false); setSub(null); setTab(t); if (t !== "clients") { setClientId(null); setLiveOpen(null); } setStartTab(undefined); };
  return (
    <ExerciseLibraryProvider live={live}>
    <Shell side="Coach" switchHref="/start/" tabs={tabs} tab={tab} setTab={changeTab} wide={tab === "brief" || (tab === "money" && !gym) || tab === "build" || (tab === "clients" && !account)} actions={<><button className="iconbtn ib" onClick={openFind} aria-label={t("Find")} title={`${t("Find")} (/ or ⌘K)`}><Icons.search width={16} height={16} aria-hidden="true" /><span>{t("Find")}</span></button><button className="iconbtn ib" aria-pressed={account} aria-label={t("Account")} title={t("Account")} onClick={() => setAccount((a) => !a)}><Icons.account width={16} height={16} aria-hidden="true" /><span>{t("Account")}</span></button>{signOut && <button className="iconbtn" onClick={signOut}>{t("Sign out")}</button>}</>}>
      <Suspense fallback={<div className="card"><div className="small">Loading…</div></div>}>
      {account && <><div className="full"><BackLink onClick={() => setAccount(false)}>{t("Back")}</BackLink></div><div className="full"><AreaHeader icon="account" eyebrow={t("Account")} title={t("Settings and account")} small /></div><UnitsAndLanguage heading={false} /><AccountScreen say={say} heading={false} /></>}
      {!account && tab === "brief" && <Brief planBlock={(id) => { if (live) live.setActiveClientId(id); changeTab("build"); setSub({ tab: "build", to: "block", nonce: Date.now() }); }} key={subFor("brief")?.nonce} start={subFor("brief")?.to as "calendar" | "twin" | "review" | undefined} openClient={openClient} openLiveClient={openLiveClient} openClients={() => changeTab("clients")} openBusiness={() => changeTab("money")} openBuilder={() => changeTab("build")} openPage={() => { changeTab("money"); setSub({ tab: "money", to: "grow", nonce: Date.now() }); }} say={say} clientCount={live?.clients?.length} clients={live?.clients} live={live} />}
      {!account && tab === "clients" && (live ? <LiveClients key={`${liveOpen ?? ""}:${openNonce}`} live={live} say={say} goBuild={goBuild} initialOpen={liveOpen} startTab={startTab} /> : <Clients key={openNonce} id={clientId} setId={(id) => { setStartTab(undefined); setClientId(id); }} say={say} goBuild={goBuild} startTab={startTab} />)}
      {!account && tab === "chat" && <Messages key={subFor("chat")?.nonce} start={subFor("chat")?.to as MessagesStart | undefined} live={live} say={say} />}
      {!account && tab === "build" && <Builder key={subFor("build")?.nonce} start={subFor("build")?.to as BuilderStart | undefined} say={say} onInvite={() => setTab("clients")} live={live} />}
      {!account && tab === "food" && <CoachNutrition live={live} say={say} />}
      {!account && tab === "money" && (gym && gymApi ? <CoachGym onBack={() => setGym(false)} say={say} /> : <Business key={subFor("money")?.nonce} start={subFor("money")?.to as BusinessStart | undefined} live={live} say={say} openGym={gymApi ? () => setGym(true) : undefined} />)}
      </Suspense>
      {finding && <QuickFind items={find.items} starter={find.starter} onPick={onFind} onClose={() => setFinding(false)} />}
      {toast}
    </Shell>
    </ExerciseLibraryProvider>
  );
}

/** A coach who opened a gym invite link (/coach/?gym=…): join the gym, drop the token from the address, open the Gym screen. */
function useGymInviteLink(db: SupabaseClient | undefined, show: () => void) {
  const done = useRef(false);
  useEffect(() => {
    const token = new URLSearchParams(location.search).get("gym");
    if (!token || !db || done.current) return;
    done.current = true;
    history.replaceState(null, "", location.pathname);
    void acceptGymInvite(db, token).then(
      (name) => { gymInviteNote.text = `Welcome to ${name}. You're in the team.`; },
      (e: unknown) => { gymInviteNote.text = e instanceof Error ? e.message : String(e); },
    ).then(show);
  }, [db, show]);
}

/** Toasts the coach when the client finishes a session while the app is open, whatever tab they are on. */
function useFinishedAlert(say: (m: string) => void) {
  const store = useStore();
  const { clientName } = useAppInfo();
  const { status } = useStoreStatus();
  const { log } = useApexState(store);
  // What was already there when this client's data loaded; only a change after that is news.
  const seen = useRef<{ store: unknown; key: string } | null>(null);
  useEffect(() => {
    if (status !== "ready") return;
    const key = log ? JSON.stringify(log) : "";
    if (seen.current?.store !== store) {
      seen.current = { store, key };
      return;
    }
    if (key && key !== seen.current.key && log && key !== coachRunLog.key) say(`${firstName(clientName) || "Your client"} finished ${log.workoutName}${log.prs ? ` · ${log.prs} PR` : ""}`);
    seen.current.key = key;
  }, [store, status, log, clientName, say]);
}
