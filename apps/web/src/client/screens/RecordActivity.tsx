import { RECORD_SPORTS, addFix, averagePace, currentPace, finishRecording, formatDuration, movingSeconds, newKey, parseRecordCommand, pauseRecording, recordStatusLine, resumeRecording, sportLabel, splitLine, startRecording, type Activity, type GpsFix, type RecordCommand, type Recording, type Sport } from "@apex/core";
import { Icons, LiveRouteMap, SATELLITE_ON, SportIcon, useSatellite, useUnits } from "@apex/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHandsFree, useWakeLock } from "../../app/handsFree";

/* Cardio → Record: a run, ride, walk or hike recorded with the phone's GPS on a live map. Distance, time and pace
   update every second; the coach voice calls each km (or mile) and answers "how far?"; "pause" and "keep going"
   work hands-free. Finishing saves a normal activity, so the coach sees it with its map, splits and charts. */

const KEY = "apex-rec-v1";
const PREF = "apex-rec-prefs-v1";

interface Prefs { sport: Sport; voice: boolean; listen: boolean }
const loadPrefs = (): Prefs => {
  try { const p = JSON.parse(localStorage.getItem(PREF) ?? "null") as Partial<Prefs> | null; if (p && RECORD_SPORTS.includes(p.sport as Sport)) return { sport: p.sport as Sport, voice: p.voice !== false, listen: !!p.listen }; } catch { /* first time */ }
  return { sport: "run", voice: true, listen: false };
};
/** A recording still in progress (the page was closed or reloaded), if it's from the last 6 hours. */
const loadUnfinished = (): Recording | null => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Recording | null;
    return r && Array.isArray(r.points) && Date.now() - r.startedAt < 6 * 3600_000 ? r : null;
  } catch { return null; }
};
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* fine */ } };

type GpsState = { status: "finding" | "ok" | "denied" | "none"; fix: GpsFix | null };

/** Watches the phone's position while `on`. */
function useGps(on: boolean, onFix: (f: GpsFix) => void): GpsState {
  const [st, setSt] = useState<GpsState>({ status: typeof navigator !== "undefined" && navigator.geolocation ? "finding" : "none", fix: null });
  const cb = useRef(onFix);
  cb.current = onFix;
  useEffect(() => {
    if (!on || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const f: GpsFix = { t: p.timestamp || Date.now(), lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, ele: p.coords.altitude };
        setSt({ status: "ok", fix: f });
        cb.current(f);
      },
      (e) => setSt((s) => ({ ...s, status: e.code === e.PERMISSION_DENIED ? "denied" : s.fix ? "ok" : "finding" })),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on]);
  return st;
}

export function RecordActivity({ onClose, onSaved }: { onClose: () => void; onSaved: (a: Activity) => void }) {
  const u = useUnits();
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((s) => { const n = { ...s, ...p }; try { localStorage.setItem(PREF, JSON.stringify(n)); } catch { /* fine */ } return n; });
  const [unfinished, setUnfinished] = useState<Recording | null>(loadUnfinished);
  const [rec, setRec] = useState<Recording | null>(null);
  const [follow, setFollow] = useState(true);
  const [sat, setSat] = useSatellite();
  const [finishing, setFinishing] = useState(false);
  const [tick, setTick] = useState(0);
  const recRef = useRef(rec);
  recRef.current = rec;
  const savedAt = useRef(0);

  const gps = useGps(true, (f) => {
    setRec((r) => {
      if (!r) return r;
      const next = addFix(r, f);
      if (f.t - savedAt.current > 5000) { savedAt.current = f.t; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* full */ } }
      return next;
    });
  });

  // The clock shows elapsed time between fixes too, so it never looks stuck.
  useEffect(() => {
    if (!rec || rec.paused) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [!!rec, rec?.paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (c: RecordCommand) => {
    const r = recRef.current;
    if (!r) return;
    switch (c.kind) {
      case "pause": if (!r.paused) { setRec(pauseRecording(r)); hf.say("Paused.", { interrupt: true }); } return;
      case "resume": if (r.paused) { setRec(resumeRecording(r, Date.now())); hf.say("Recording.", { interrupt: true }); } return;
      case "status": hf.say(recordStatusLine(r), { interrupt: true }); return;
      case "finish": setRec(pauseRecording(r)); setFinishing(true); hf.say(`Paused. ${recordStatusLine(r)} Tap save to finish.`, { interrupt: true }); return;
      case "stopListening": setPrefs({ listen: false }); return;
    }
  };
  const actRef = useRef(act);
  actRef.current = act;
  const hf = useHandsFree<RecordCommand>(prefs.listen && !!rec && !finishing, (c) => actRef.current(c), parseRecordCommand);
  useWakeLock(!!rec);

  // Voice: each km (or mile), and when it pauses itself.
  const marks = rec?.marks.length ?? 0;
  const auto = rec?.autoPaused ?? false;
  useEffect(() => { if (rec && marks && prefs.voice) { const l = splitLine(rec); if (l) hf.say(l); } }, [marks]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (rec && prefs.voice && !rec.paused) hf.say(auto ? "Auto paused." : marks || rec.metres > 20 ? "Moving again." : ""); }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (from?: Recording) => {
    const r = from ?? startRecording(prefs.sport, u.distance, Date.now());
    const withFix = !from && gps.fix && gps.status === "ok" ? addFix(r, { ...gps.fix, t: Date.now() }) : r;
    setRec(from ? resumeRecording(r, Date.now()) : withFix);
    setUnfinished(null);
    if (prefs.voice) hf.say(from ? "Recording again." : `${sportLabel(prefs.sport)} started. Go.`, { interrupt: true });
  };

  const route = useMemo(() => (rec?.points ?? []).filter((p) => p.lat !== undefined).map((p) => [p.lat!, p.lon!] as [number, number]), [rec?.points]);
  const here: [number, number] | null = gps.fix ? [gps.fix.lat, gps.fix.lon] : route.at(-1) ?? null;
  const acc = gps.fix?.acc ?? null;
  const signal = gps.status === "denied" ? "Location blocked" : gps.status === "none" ? "No GPS here" : !gps.fix ? "Finding GPS" : acc !== null && acc <= 12 ? "GPS strong" : acc !== null && acc <= 30 ? "GPS good" : "GPS weak";
  const bars = !gps.fix ? 0 : acc !== null && acc <= 12 ? 3 : acc !== null && acc <= 30 ? 2 : 1;
  const sport = rec?.sport ?? prefs.sport;

  // Live clock: moving time, plus the seconds since the last fix while moving.
  void tick;
  const sinceFix = rec && !rec.paused && !rec.autoPaused && rec.last ? Math.min(3, Math.max(0, (Date.now() - rec.last.t) / 1000)) : 0;
  const secs = rec ? movingSeconds(rec) + Math.floor(sinceFix) : 0;
  const dist = rec ? u.dist(rec.metres, sport) : u.dist(0, sport);
  const [distN, distU] = (() => { const i = dist.lastIndexOf(" "); return [dist.slice(0, i), dist.slice(i + 1)]; })();
  const lastSplit = rec && rec.marks.length ? rec.marks.at(-1)! - (rec.marks.at(-2) ?? 0) : null;

  return (
    <div className={`rec dark-scope ${rec?.paused ? "rec-paused" : ""}`} role="dialog" aria-label={`Record a ${sportLabel(sport).toLowerCase()}`}>
      <LiveRouteMap route={route} here={here} accuracy={acc} follow={follow || !rec} paused={!!rec && (rec.paused || rec.autoPaused)} satellite={sat}>
        <div className="rec-top">
          {(!rec || rec.paused) && <button className="wt-pill" onClick={() => { if (rec && !confirm("Leave without saving? The recording will be lost.")) return; if (rec) forget(); onClose(); }} aria-label="Close"><Icons.close width={16} height={16} /></button>}
          <span className={`wt-pill rec-gps b${bars}`} role="status"><span className="rec-bars" aria-hidden><i /><i /><i /></span>{signal}</span>
          <span className="grow" />
          <button className={`wt-pill ${prefs.voice ? "on" : ""}`} aria-pressed={prefs.voice} aria-label="Coach voice" onClick={() => setPrefs({ voice: !prefs.voice })}>{prefs.voice ? <Icons.sound width={15} height={15} /> : <Icons.soundOff width={15} height={15} />}</button>
          {hf.supported.listen && <button className={`wt-pill ${prefs.listen ? "on" : ""}`} aria-pressed={prefs.listen} aria-label="Listen for commands" onClick={() => setPrefs({ listen: !prefs.listen })}><Icons.mic width={15} height={15} /></button>}
        </div>
        {SATELLITE_ON && (
          <button className={`rec-follow rec-sat ${sat ? "on" : ""}`} aria-pressed={sat} aria-label={sat ? "Street map" : "Satellite view"} onClick={() => setSat(!sat)}>
            <Icons.satellite width={20} height={20} />
          </button>
        )}
        {rec && (
          <button className="rec-follow" aria-label={follow ? "Show the whole route" : "Follow me"} onClick={() => setFollow(!follow)}>
            {follow ? <Icons.route width={20} height={20} /> : <Icons.locate width={20} height={20} />}
          </button>
        )}
        {rec?.autoPaused && !rec.paused && <div className="rec-flag">Auto-paused · moves again when you do</div>}
        {rec?.paused && !finishing && <div className="rec-flag">Paused</div>}

        <div className="rec-panel">
          {!rec ? (
            <>
              {unfinished ? (
                <div className="rec-resume">
                  <div><b>Carry on your {sportLabel(unfinished.sport).toLowerCase()}?</b><small>{u.dist(unfinished.metres, unfinished.sport)} · {formatDuration(movingSeconds(unfinished))} recorded before the app closed.</small></div>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="wt-pill" onClick={() => { forget(); setUnfinished(null); }}>Discard</button>
                    <button className="wt-pill on" onClick={() => start(unfinished)}>Carry on</button>
                  </div>
                </div>
              ) : null}
              <div className="rec-sports" role="radiogroup" aria-label="What are you doing?">
                {RECORD_SPORTS.map((s) => (
                  <button key={s} role="radio" aria-checked={prefs.sport === s} className={prefs.sport === s ? "on" : ""} onClick={() => setPrefs({ sport: s })}>
                    <SportIcon sport={s} size={18} /><span>{sportLabel(s)}</span>
                  </button>
                ))}
              </div>
              <div className="rec-ready">
                <div className="rec-ready-text">
                  <b>{gps.status === "denied" ? "Allow location to record" : gps.status === "none" ? "This browser has no GPS" : gps.fix ? `Ready to ${prefs.sport === "ride" ? "ride" : prefs.sport}` : "Finding you…"}</b>
                  <small>{gps.status === "denied" ? "Turn on location for this site in your phone's settings, then come back." : "Keep APEX open: the screen stays on while you record. The coach voice calls every " + (prefs.sport === "ride" ? `5 ${u.distance}` : u.distance === "mi" ? "mile" : "km") + "."}</small>
                </div>
                <button className="rec-go" disabled={gps.status !== "ok"} onClick={() => start()} aria-label="Start recording">
                  <span>Start</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="rec-stats">
                <div className="rec-big"><small>Time</small><b className="num">{formatDuration(secs)}</b></div>
                <div className="rec-big"><small>Distance</small><b className="num">{distN}<em>{distU}</em></b></div>
                <div className="rec-small"><small>{sport === "ride" ? "Speed now" : "Pace now"}</small><b className="num">{currentPace(rec)}</b></div>
                <div className="rec-small"><small>Average</small><b className="num">{averagePace(rec)}</b></div>
                <div className="rec-small"><small>Last {sport === "ride" ? `5 ${u.distance}` : u.distance}</small><b className="num">{lastSplit !== null ? formatDuration(lastSplit) : "–"}</b></div>
              </div>
              <div className="rec-ctrl">
                {rec.paused ? (
                  <>
                    <button className="rec-btn ghost" onClick={() => setFinishing(true)}><Icons.check width={20} height={20} /> Finish</button>
                    <button className="rec-btn act" onClick={() => act({ kind: "resume" })}><Icons.play width={20} height={20} /> Resume</button>
                  </>
                ) : (
                  <button className="rec-btn act wide" onClick={() => act({ kind: "pause" })}><Icons.pause width={20} height={20} /> Pause</button>
                )}
              </div>
              {prefs.listen && <div className="wt-heard">{hf.heard ? <>Heard: <q>{hf.heard}</q></> : "Say “how far”, “pause” or “keep going”"}</div>}
            </>
          )}
        </div>
      </LiveRouteMap>
      {finishing && rec && <FinishSheet rec={rec} onBack={() => setFinishing(false)} onDiscard={() => { forget(); onClose(); }} onSave={(name, rpe) => {
        const a = finishRecording(rec, newKey(), name);
        forget();
        if (a) onSaved({ ...a, ...(rpe ? { rpe } : {}) });
        else onClose();
      }} />}
    </div>
  );
}

function FinishSheet({ rec, onBack, onDiscard, onSave }: { rec: Recording; onBack: () => void; onDiscard: () => void; onSave: (name: string, rpe: number | null) => void }) {
  const u = useUnits();
  const [name, setName] = useState("");
  const [rpe, setRpe] = useState<number | null>(null);
  const tooShort = rec.metres < 50 || movingSeconds(rec) < 30;
  return (
    <div className="rec-finish" role="dialog" aria-label="Save this recording">
      <div className="rec-finish-card">
        <div className="eyebrow">Finish {sportLabel(rec.sport).toLowerCase()}</div>
        <div className="rec-sum">
          <div><small>Distance</small><b className="num">{u.dist(rec.metres, rec.sport)}</b></div>
          <div><small>Time</small><b className="num">{formatDuration(movingSeconds(rec))}</b></div>
          <div><small>{rec.sport === "ride" ? "Speed" : "Pace"}</small><b className="num">{averagePace(rec)}</b></div>
        </div>
        {tooShort ? (
          <div className="small" style={{ color: "var(--text2)" }}>That's too short to save (under 50 m or 30 seconds). Resume to keep going, or discard it.</div>
        ) : (
          <>
            <label className="small">Name (optional)<input className="field" placeholder="e.g. Sunday long run" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <div className="small">How did it feel? <span className="tiny">1 easy · 10 all out</span>
              <div className="cx-feel" style={{ marginTop: 6 }}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} className={rpe === n ? "on" : ""} onClick={() => setRpe(n)} aria-pressed={rpe === n}>{n}</button>)}
              </div>
            </div>
          </>
        )}
        <div className="rec-ctrl">
          <button className="rec-btn ghost" onClick={onBack}><Icons.play width={18} height={18} /> Resume</button>
          {tooShort
            ? <button className="rec-btn act" onClick={onDiscard}><Icons.trash width={18} height={18} /> Discard</button>
            : <button className="rec-btn act" onClick={() => onSave(name, rpe)}><Icons.check width={18} height={18} /> Save</button>}
        </div>
        {!tooShort && <button className="link" style={{ color: "var(--crit)", alignSelf: "center" }} onClick={() => { if (confirm("Discard this recording?")) onDiscard(); }}>Discard</button>}
      </div>
    </div>
  );
}
