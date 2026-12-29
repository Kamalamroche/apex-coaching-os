import { useApexState } from "@apex/core/react";
import { Celebrate, DashPopHost, Shell, dashPop, useT, useToast, type TabDef } from "@apex/ui";
import { dashWin, type QuickLogId, type Workout } from "@apex/core";
import { useFeatures } from "../data/features";
import { useDashReminders } from "../app/DashParts";
import { useEffect, useState, useSyncExternalStore } from "react";
import { demoShownBrand, onDemoBrandChange } from "../data/brand";
import { OfflineBanner, useAppInfo } from "../app/AppContext";
import { useOpenFromNotification } from "../app/PushParts";
import { useStore } from "../data/StoreContext";
import { Chat } from "./screens/Chat";
import { CheckIn } from "./screens/CheckIn";
import { Intake } from "./screens/Intake";
import { More, type MoreView } from "./screens/More";
import { Player } from "./screens/Player";
import { Progress } from "./screens/Progress";
import { Today } from "./screens/Today";
import { SignRequired, useClientAgreements } from "./screens/Agreements";
import { Train } from "./screens/Train";
import { Onboarding, useOnboarding } from "./Onboarding";
import { QuickButton, QuickLogSheet } from "./QuickLog";

/* Demo: the brand the coach side of the demo saved. Cached so the snapshot stays the same object between reads. */
let demoCache: { raw: string | null | undefined; brand: ReturnType<typeof demoShownBrand> } = { raw: undefined, brand: null };
function demoBrandSnapshot() {
  let raw: string | null = null;
  try { raw = localStorage.getItem("apex-brand-v1"); } catch { /* none */ }
  if (raw !== demoCache.raw) demoCache = { raw, brand: demoShownBrand() };
  return demoCache.brand;
}

type Tab = "today" | "train" | "progress" | "chat" | "more";

/** `notice`: a one-off message to show on arrival, e.g. after coming back from Strava. */
export function ClientApp({ notice }: { notice?: string | null }) {
  const store = useStore();
  const { coachName, signOut, mode, brand: liveBrand } = useAppInfo();
  const demoBrand = useSyncExternalStore(onDemoBrandChange, demoBrandSnapshot);
  const brand = mode === "live" ? liveBrand ?? null : demoBrand;
  const { messages } = useApexState(store);
  const [tab, setTab] = useState<Tab>("today");
  const [playing, setPlaying] = useState(false);
  // A session from the coach's shelf, played instead of today's planned day.
  const [extra, setExtra] = useState<Workout | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);
  const [party, setParty] = useState(0); // confetti when a check-in is sent
  const feature = useFeatures();
  const dashOn = feature("dash");
  const motionOn = feature("motion");
  useDashReminders(dashOn);
  // Calm mode (set by the coach): still pictures, no celebrations or moving parts anywhere in the client app.
  useEffect(() => {
    document.documentElement.classList.toggle("calm-motion", !motionOn);
    return () => document.documentElement.classList.remove("calm-motion");
  }, [motionOn]);
  const [checkingIn, setCheckingIn] = useState(false);
  const [intaking, setIntaking] = useState(false);
  // Opens More straight on a screen, e.g. Team from Today.
  const [moreStart, setMoreStart] = useState<{ view: MoreView; n: number } | null>(null);
  const [quick, setQuick] = useState(false);
  const [progressOpen, setProgressOpen] = useState<{ sheet: "measure" | "photos"; n: number } | null>(null);
  const [toast, say] = useToast();
  const agreements = useClientAgreements();
  const welcome = useOnboarding(agreements);
  const [welcomed, setWelcomed] = useState(false);
  const inWelcome = !!welcome?.length && !welcomed;
  const t = useT();
  const tabs: TabDef<Tab>[] = [
    { id: "today", icon: "today", label: "Today" },
    { id: "train", icon: "train", label: "Train" },
    { id: "progress", icon: "progress", label: "Progress" },
    { id: "chat", icon: "chat", label: "Messages", dot: messages.at(-1)?.from === "coach" },
    { id: "more", icon: "more", label: "More" },
  ];
  useOpenFromNotification<Tab>({ chat: "chat", today: "today" }, (t) => { setCheckingIn(false); setIntaking(false); setTab(t); });
  const start = () => setPlaying(true);
  const openCheckIn = () => { setCheckingIn(true); window.scrollTo(0, 0); };
  const openIntake = () => { setIntaking(true); window.scrollTo(0, 0); };
  const openMoreView = (view: MoreView) => { setCheckingIn(false); setIntaking(false); setMoreStart((p) => ({ view, n: (p?.n ?? 0) + 1 })); setTab("more"); window.scrollTo(0, 0); };
  const quickPick = (id: QuickLogId) => {
    setQuick(false);
    if (id === "workout") { start(); return; }
    if (id === "checkin") { openCheckIn(); return; }
    if (id === "food") { openMoreView("food"); return; }
    if (id === "water") { openMoreView("habits"); return; }
    if (id === "message") { setCheckingIn(false); setIntaking(false); setTab("chat"); window.scrollTo(0, 0); return; }
    setCheckingIn(false); setIntaking(false); setTab("progress"); window.scrollTo(0, 0);
    setProgressOpen((p) => ({ sheet: id === "photo" ? "photos" : "measure", n: (p?.n ?? 0) + 1 }));
  };
  useEffect(() => {
    if (!notice) return;
    say(notice);
  }, [notice, say]);

  if (playing) {
    return <Player workout={extra ?? undefined} onExit={() => { setPlaying(false); setExtra(null); }} onDone={() => { setPlaying(false); setExtra(null); setTab("today"); say(`Session saved · ${coachName} can see it`); }} />;
  }
  return (
    <Shell side="Client" switchHref="/start/" brand={brand} tabs={tabs} tab={tab} quick={!inWelcome && agreements.required.length === 0 && tab !== "chat" ? <QuickButton open={quick} onClick={() => setQuick((q) => !q)} /> : undefined} setTab={(t) => { setCheckingIn(false); setIntaking(false); setMoreStart(null); setTab(t); }} actions={signOut && <button className="iconbtn" onClick={signOut}>{t("Sign out")}</button>}>
      <OfflineBanner />
      {welcome === null ? <div className="card"><div className="small">Loading…</div></div> : inWelcome ? <Onboarding steps={welcome} agreements={agreements} onFinish={() => { setWelcomed(true); setTab("today"); }} say={say} /> : agreements.required.length > 0 ? <SignRequired list={agreements.required} onSigned={agreements.reload} say={say} /> : <>
      {checkingIn && !intaking && <CheckIn onExit={() => setCheckingIn(false)} onDone={() => { setCheckingIn(false); setTab("today"); window.scrollTo(0, 0); setParty((n) => n + 1); say(`Check-in sent · ${coachName} can see it`); if (dashOn) { const w = dashWin("checkin", coachName); dashPop(w.clip, w.line); } }} />}
      {party > 0 && motionOn && <Celebrate key={party} />}
      {intaking && <Intake onExit={() => setIntaking(false)} onDone={() => { setIntaking(false); setTab("today"); window.scrollTo(0, 0); say(`Sent · ${coachName} can see your answers`); }} />}
      {!checkingIn && !intaking && tab === "today" && <Today start={start} checkedIn={checkedIn} onCheckIn={() => { setCheckedIn(true); say(`Thanks, ${coachName} will see this`); }} openCheckIn={openCheckIn} openIntake={openIntake} say={say} openTeam={() => { setMoreStart((p) => ({ view: "team", n: (p?.n ?? 0) + 1 })); setTab("more"); window.scrollTo(0, 0); }} openMore={(view) => { setMoreStart((p) => ({ view, n: (p?.n ?? 0) + 1 })); setTab("more"); window.scrollTo(0, 0); }} openChat={() => { setTab("chat"); window.scrollTo(0, 0); }} unread={messages.at(-1)?.from === "coach"} go={(id) => {
        const more = (view: "account" | "habits") => { setMoreStart((p) => ({ view, n: (p?.n ?? 0) + 1 })); setTab("more"); window.scrollTo(0, 0); };
        if (id === "intake") openIntake(); else if (id === "checkin") openCheckIn(); else if (id === "notifications") more("account"); else if (id === "habit") more("habits");
        else { setTab(id === "hello" ? "chat" : "train"); window.scrollTo(0, 0); }
      }} />}
      {!checkingIn && !intaking && tab === "train" && <Train start={start} startExtra={(w) => { setExtra(w); setPlaying(true); window.scrollTo(0, 0); }} say={say} />}
      {!checkingIn && !intaking && tab === "progress" && <Progress say={say} openCheckIn={openCheckIn} open={progressOpen} />}
      {!checkingIn && !intaking && tab === "chat" && <Chat say={say} />}
      {!checkingIn && !intaking && tab === "more" && <More key={moreStart?.n ?? 0} say={say} start={moreStart?.view ?? null} goTrain={() => { setTab("train"); window.scrollTo(0, 0); }} />}
      </>}
      {quick && <QuickLogSheet onPick={quickPick} onClose={() => setQuick(false)} />}
      <DashPopHost on={dashOn} />
      {toast}
    </Shell>
  );
}
