import { WEARABLE_ORDER, WEARABLES, type WearableProvider } from "@apex/core";
import { Icons, Label, MetricRow, MetricRows, SwipeRow, SwipeTip, Tint } from "@apex/ui";
import { useState, type CSSProperties } from "react";
import { useAppInfo } from "../../app/AppContext";
import { useActivities, useActivityContext } from "../../data/ActivityContext";
import { PageBanner } from "../../app/PageBanner";

/* What can feed APEX today and what is on the way. Plain text badges, no other company's logos. */
const BADGE: Record<WearableProvider, string> = { garmin: "GA", whoop: "WH", oura: "OU", fitbit: "FB", polar: "PO" };
/** One colour per device so the list is easy to scan: colour only, no company branding. */
const TINT: Record<WearableProvider, string> = { garmin: "var(--viz-1)", whoop: "var(--viz-3)", oura: "var(--viz-4)", fitbit: "var(--viz-2)", polar: "var(--gold)" };
const LATER: { badge: string; name: string; what: string; status: string }[] = [
  { badge: "AH", name: "Apple Health and Apple Watch", what: "Needs the APEX iPhone app. Until then, let your Watch sync to Strava and connect Strava here.", status: "Needs phone app" },
  { badge: "HC", name: "Android Health Connect", what: "Needs the APEX Android app.", status: "Needs phone app" },
];

export function ConnectedApps({ say }: { say: (m: string) => void }) {
  const { strava, wearables } = useActivityContext();
  const { connections, status } = useActivities();
  const { coachName } = useAppInfo();
  const [busy, setBusy] = useState<"sync" | "off" | null>(null);
  const [wBusy, setWBusy] = useState<string | null>(null);
  const [wError, setWError] = useState<Partial<Record<WearableProvider, string>>>({});
  const runW = async (p: WearableProvider, kind: "sync" | "off") => {
    if (!wearables) return;
    setWBusy(`${p}:${kind}`);
    setWError((e) => ({ ...e, [p]: undefined }));
    try {
      if (kind === "sync") {
        const n = await wearables.sync(p);
        say(n ? `${n} nights from ${WEARABLES[p].name}` : `Up to date with ${WEARABLES[p].name}`);
      } else {
        await wearables.disconnect(p);
        say(`${WEARABLES[p].name} disconnected`);
      }
    } catch (e) {
      setWError((x) => ({ ...x, [p]: e instanceof Error ? e.message : String(e) }));
    } finally {
      setWBusy(null);
    }
  };
  const [error, setError] = useState<string | null>(null);
  const strv = connections.find((c) => c.provider === "strava");

  const run = async (kind: "sync" | "off") => {
    if (!strava) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === "sync") {
        const n = await strava.sync();
        say(n ? `${n} activit${n === 1 ? "y" : "ies"} from Strava` : "Up to date with Strava");
      } else {
        await strava.disconnect();
        say("Strava disconnected");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const when = (at?: string | null) => (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null);
  const linked = (strv ? 1 : 0) + WEARABLE_ORDER.filter((p) => connections.some((c) => c.provider === p)).length;
  const ready = WEARABLE_ORDER.filter((p) => !connections.some((c) => c.provider === p) && (wearables?.available(p) ?? false)).length + (!strv && strava?.available ? 1 : 0);

  return (
    <>
      <PageBanner pic="connected" title="Apps" caption="Your watch and apps" />
      <MetricRows>
        <MetricRow icon="check" tint="var(--good)" value={linked} label="Connected" status={linked > 0 ? { tone: "good", label: "Syncing" } : { tone: "neutral", label: "None yet" }} />
        <MetricRow icon="plus" tint="var(--act)" value={ready} label="Ready to add" status={ready > 0 ? { tone: "mixed", label: "Add below" } : undefined} />
        <MetricRow icon="phone" tint="var(--viz-1)" value={LATER.length} label="Coming with the phone app" status={{ tone: "neutral", label: "Later" }} />
      </MetricRows>
      <Tint tint="var(--viz-1)" className="cx-note">
        <span className="tn-ico"><Icons.shield /></span>
        <span>What you connect shows up in Cardio, and {coachName} sees it on your profile. APEX only reads, with one exception: a workout goes to your Strava when you tap Send to Strava after a session. Nothing else is ever posted or changed.</span>
      </Tint>
      {linked > 0 && <SwipeTip id="apps">Swipe a connected app right to sync it now.</SwipeTip>}
      <section>
        <div className="sect"><h2 className="h2">Works now</h2></div>
        <div className="cx-list">
          <SwipeRow right={strv && !busy ? { label: "Sync now", tone: "var(--act)", icon: <Icons.rotate />, onAct: () => void run("sync") } : undefined}>
            <div className={`cx-app ${strv ? "on" : ""}`}>
              <div className="cx-app-badge" style={{ "--tint": "var(--act)" } as CSSProperties}>ST</div>
              <div className="grow">
                <div className="h3">Strava</div>
                <div className="small">{strv ? `${strv.athleteName ? `As ${strv.athleteName}` : "Connected"}${strv.lastSyncAt ? ` · last sync ${when(strv.lastSyncAt)}` : ""}` : "Runs, rides, swims and more, with routes and heart rate. Your watch can sync to Strava first."}</div>
                {strv && <span className="cx-state on">Connected</span>}
                {error && <div className="small" style={{ color: "var(--crit)", marginTop: 4 }}>{error}</div>}
                {status === "needs-update" && <div className="small" style={{ color: "var(--warn)", marginTop: 4 }}>Waiting on a database update from {coachName}.</div>}
                {strv ? (
                  <div className="cx-btns">
                    <button className="btn sm act" disabled={!!busy} onClick={() => void run("sync")}><Icons.rotate width={14} height={14} /> {busy === "sync" ? "Syncing…" : "Sync now"}</button>
                    <button className="btn sm ghost" disabled={!!busy} onClick={() => void run("off")}>{busy === "off" ? "…" : "Disconnect"}</button>
                  </div>
                ) : strava?.available ? (
                  <div className="cx-btns"><button className="btn sm act" disabled={status === "needs-update"} onClick={() => strava.connect()}><Icons.plus width={14} height={14} /> Connect</button></div>
                ) : (
                  <span className="cx-state">Soon</span>
                )}
              </div>
            </div>
          </SwipeRow>
          <div className="cx-app">
            <div className="cx-app-badge" style={{ "--tint": "var(--viz-1)" } as CSSProperties}>FIT</div>
            <div className="grow">
              <div className="h3">Upload from any watch</div>
              <div className="small">GPX, TCX or FIT files from Garmin, Coros, Polar, Suunto, Wahoo, Zwift or Strava. Use Upload file on the Cardio screen.</div>
              <div className="cx-btns"><Label kind="data">Ready</Label></div>
            </div>
          </div>
        </div>
      </section>
      <section>
        <div className="sect"><h2 className="h2">Watches and rings</h2><span className="tiny">Sleep, HRV, recovery</span></div>
        <div className="cx-list">
          {WEARABLE_ORDER.map((p) => {
            const w = WEARABLES[p];
            const c = connections.find((x) => x.provider === p);
            const can = wearables?.available(p) ?? false;
            return (
              <SwipeRow key={p} right={c && !wBusy ? { label: "Sync now", tone: "var(--act)", icon: <Icons.rotate />, onAct: () => void runW(p, "sync") } : undefined}>
                <div className={`cx-app ${c ? "on" : ""}`}>
                  <div className="cx-app-badge" style={{ "--tint": TINT[p] } as CSSProperties}>{BADGE[p]}</div>
                  <div className="grow">
                    <div className="h3">{w.name}</div>
                    <div className="small">{c ? `${c.athleteName ? `As ${c.athleteName}` : "Connected"}${c.lastSyncAt ? ` · last sync ${when(c.lastSyncAt)}` : ""}` : w.brings}</div>
                    {c ? <span className="cx-state on">Connected</span> : !can && <span className="cx-state">{w.needsApproval ? "Waiting on Garmin" : "Coming soon"}</span>}
                    {wError[p] && <div className="small" style={{ color: "var(--crit)", marginTop: 4 }}>{wError[p]}</div>}
                    {c ? (
                      <div className="cx-btns">
                        <button className="btn sm act" disabled={!!wBusy} onClick={() => void runW(p, "sync")}><Icons.rotate width={14} height={14} /> {wBusy === `${p}:sync` ? "Syncing…" : "Sync now"}</button>
                        <button className="btn sm ghost" disabled={!!wBusy} onClick={() => void runW(p, "off")}>{wBusy === `${p}:off` ? "…" : "Disconnect"}</button>
                      </div>
                    ) : can ? (
                      <div className="cx-btns"><button className="btn sm act" disabled={status === "needs-update"} onClick={() => wearables?.connect(p)}><Icons.plus width={14} height={14} /> Connect</button></div>
                    ) : null}
                  </div>
                </div>
              </SwipeRow>
            );
          })}
        </div>
      </section>
      <section>
        <div className="sect"><h2 className="h2">Needs the APEX phone app</h2></div>
        <div className="cx-list">
          {LATER.map((x) => (
            <div key={x.name} className="cx-app">
              <div className="cx-app-badge" style={{ "--tint": "var(--text3)" } as CSSProperties}>{x.badge}</div>
              <div className="grow"><div className="h3">{x.name}</div><div className="small">{x.what}</div><span className="cx-state">{x.status}</span></div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
