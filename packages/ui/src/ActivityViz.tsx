import { distanceFrom, fitView, formatDuration, formatPace, HR_ZONES, metresPer, speedUnit, splitsIn, type DistanceUnit, TILE, tilesFor, viewPx, type Activity, type CalendarDay, type ProfilePoint, type Sport, type Split, type TileRef } from "@apex/core";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { niceTicks } from "./chartKit";
import { ChartDelta, ChartPill, ChartReading, ChartStats } from "./chartFrame";
import { BarChart } from "./BarChart";
import { Icons } from "./icons";
import { usePrefs } from "./prefs";

/* Cardio visuals: the route on a street map, the pace / heart rate / elevation analysis, splits,
   heart-rate zones and weekly bars. Plain SVG over map tiles; colours from the --viz tokens. */

export const SportIcon = ({ sport, size = 20 }: { sport: Sport; size?: number }) => {
  const I = sport === "other" ? Icons.pulse : Icons[sport];
  return <I width={size} height={size} />;
};

/** Seconds per metre along the profile, smoothed over a few points so GPS jitter doesn't spike it. */
function paceSeries(profile: ProfilePoint[]): number[] {
  const raw = profile.map((_, i) => {
    const a = profile[Math.max(0, i - 1)]!;
    const b = profile[Math.min(profile.length - 1, i + 1)]!;
    return b.m > a.m ? (b.s - a.s) / (b.m - a.m) : NaN;
  });
  return raw.map((_, i) => {
    const w = raw.slice(Math.max(0, i - 3), i + 4).filter(Number.isFinite);
    return w.length ? w.reduce((x, y) => x + y, 0) / w.length : NaN;
  });
}

const quantile = (xs: number[], q: number) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))]! : 0;
};

/** True while the app shows its dark theme: the <html data-theme> override, else the OS setting. */
export function useDarkTheme(): boolean {
  const read = () => {
    if (typeof document === "undefined") return true;
    const t = document.documentElement.getAttribute("data-theme");
    return t ? t === "dark" : !window.matchMedia?.("(prefers-color-scheme: light)").matches;
  };
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const update = () => setDark(read());
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    mq?.addEventListener?.("change", update);
    return () => { mo.disconnect(); mq?.removeEventListener?.("change", update); };
  }, []);
  return dark;
}

/** The width an element is drawn at, kept up to date as it resizes. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const ENV = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
const MAPBOX = ENV.VITE_MAPBOX_TOKEN || "";
/**
 * Map tiles. With a Mapbox token (already set for satellite) the plain map uses Mapbox Light and Dark too,
 * so both views come from the same account. Without one it falls back to CARTO's free OpenStreetMap
 * basemaps. VITE_MAP_TILES overrides both ({s}, {z}, {x}, {y}, {theme}).
 * Why: CARTO's free tiles came back blank on the live app (29 Dec 2026) while Mapbox satellite loaded.
 */
const TILE_URL: string = ENV.VITE_MAP_TILES
  || (MAPBOX ? `https://api.mapbox.com/styles/v1/mapbox/{theme}/tiles/256/{z}/{x}/{y}@2x?access_token=${MAPBOX}` : "https://{s}.basemaps.cartocdn.com/{theme}/{z}/{x}/{y}@2x.png");
const USES_MAPBOX = !ENV.VITE_MAP_TILES && !!MAPBOX;
export const TILE_CREDIT = USES_MAPBOX ? "© Mapbox © OpenStreetMap" : "© OpenStreetMap contributors © CARTO";
/**
 * Satellite tiles (with roads and place names), like the satellite view in running apps. Off until a provider is set:
 * VITE_MAPBOX_TOKEN (a Mapbox public token, free tier) gives Mapbox Satellite Streets, or VITE_SATELLITE_TILES
 * takes any {z}/{x}/{y} template.
 */
const SAT_URL: string | null = ENV.VITE_SATELLITE_TILES
  || (MAPBOX ? `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${MAPBOX}` : null);
export const SATELLITE_ON = !!SAT_URL;
export const SAT_CREDIT = "© Mapbox © OpenStreetMap © Maxar";
const theme = (dark: boolean) => (USES_MAPBOX ? (dark ? "dark-v11" : "light-v11") : dark ? "dark_all" : "light_all");
export const tileSrc = (t: TileRef, dark: boolean, satellite = false) =>
  (satellite && SAT_URL ? SAT_URL : TILE_URL).replace("{s}", "abcd"[(t.x + t.y) % 4]!).replace("{theme}", theme(dark)).replace("{z}", String(t.z)).replace("{x}", String(t.x)).replace("{y}", String(t.y));

/** The athlete's choice of map or satellite, kept on this phone. */
export function useSatellite(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => { try { return SATELLITE_ON && localStorage.getItem("apex-map-sat") === "1"; } catch { return false; } });
  return [on && SATELLITE_ON, (v) => { setOn(v); try { localStorage.setItem("apex-map-sat", v ? "1" : "0"); } catch { /* fine */ } }];
}

type Metric = "pace" | "hr" | "ele";

const MAP_MODES = ["pace", "hr", "ele"] as const;

/** What the route is coloured by, per profile point. Pace becomes speed so that higher is always "more". */
function mapSeries(profile: ProfilePoint[], mode: Metric): number[] {
  if (mode === "pace") return paceSeries(profile).map((v) => (Number.isFinite(v) && v > 0 ? 1 / v : NaN));
  return profile.map((p) => (mode === "hr" ? p.hr ?? NaN : p.ele ?? NaN));
}

/** The key's end labels in the client's units: "5:12" pace, "24.1" km/h, "148" bpm, "31 m". */
function mapLabel(mode: Metric, v: number, a: Activity, du: DistanceUnit): string {
  if (mode === "pace") return formatPace(1000, 1000 / v, a.sport, du);
  return mode === "hr" ? `${Math.round(v)} bpm` : `${Math.round(v)} m`;
}

/**
 * The route on a real street map, coloured by pace, heart rate or height (blue low, orange high, with
 * the real values on the key), with distance markers, start and finish. `at` (0–1 of the distance) shows a dot that
 * follows the charts below.
 */
/** `look="mode"`: the run-mode poster. Always dark tiles, an orange route (paler where slower), glass km chips,
    and room left at the top and bottom for the overlays the screen puts there. */
export function RouteMap({ activity, height = 260, at = null, look = "plain" }: { activity: Activity; height?: number; at?: number | null; look?: "plain" | "mode" }) {
  const route = activity.detail?.route;
  const profile = activity.detail?.profile;
  const themeDark = useDarkTheme();
  const poster = look === "mode";
  const du = usePrefs().units.distance;
  const dark = poster || themeDark;
  const [box, width] = useWidth<HTMLDivElement>();
  const [failed, setFailed] = useState(0);
  const modes = profile ? MAP_MODES.filter((m) => m === "pace" || (m === "hr" ? profile.filter((q) => q.hr).length > profile.length / 2 : activity.sport !== "swim" && profile.filter((q) => q.ele !== undefined).length > profile.length / 2)) : [];
  const [mode, setMode] = useState<Metric>("pace");
  const [sat, setSat] = useSatellite();
  const drawn = useMemo(() => {
    if (!route || route.length < 2 || width < 40) return null;
    const inset = poster ? { t: 190, b: 215 } : { t: 0, b: 0 };
    const fit = fitView(route, width, Math.max(120, height - inset.t - inset.b), 30);
    const view = { ...fit, height, top: fit.top - inset.t };
    const pts = route.map(([la, ln]) => viewPx(view, la, ln));
    // The chosen measure for each route point: route and profile are both spread evenly by distance.
    // Higher heat is quicker, a higher heart rate or higher ground.
    const series = profile && profile.length > 2 ? mapSeries(profile, mode) : null;
    const lo = series ? quantile(series, 0.08) : 0;
    const hi = series ? quantile(series, 0.92) : 0;
    const heat = (i: number) => {
      if (!series || hi <= lo) return 50;
      const v = series[Math.round((i / (pts.length - 1)) * (series.length - 1))]!;
      return Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, (v - lo) / (hi - lo))) * 100) : 50;
    };
    // Group neighbouring points of a similar colour into one path, so a long route stays light to draw.
    const segs: { d: string; heat: number }[] = [];
    let cur: { d: string; heat: number } | null = null;
    for (let i = 1; i < pts.length; i++) {
      const h = Math.round(heat(i) / 10) * 10;
      const [x0, y0] = pts[i - 1]!;
      const [x1, y1] = pts[i]!;
      if (!cur || cur.heat !== h) {
        cur = { d: `M${x0.toFixed(1)} ${y0.toFixed(1)}`, heat: h };
        segs.push(cur);
      }
      cur.d += `L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    const full = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
    // A marker every km (every 500 m on a short route, 5 km on a ride), placed by share of distance.
    const unitM = activity.sport === "swim" ? 1000 : metresPer(du);
    const every = activity.sport === "ride" ? 5 * unitM : activity.sport === "swim" ? 500 : activity.metres > 3 * unitM ? unitM : unitM / 2;
    const marks = Array.from({ length: Math.floor(activity.metres / every) }, (_, j) => {
      const f = ((j + 1) * every) / activity.metres;
      const p = pts[Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))]!;
      return { x: p[0], y: p[1], label: String(((j + 1) * every) / unitM) };
    }).filter((_, j, all) => all.length <= 10 || (j + 1) % Math.ceil(all.length / 10) === 0);
    const loop = Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) < 14;
    return { view, pts, tiles: tilesFor(view), segs, full, start: pts[0]!, end: pts.at(-1)!, marks, loop, range: series && hi > lo ? ([lo, hi] as const) : null };
  }, [route, profile, activity.metres, activity.sport, width, height, mode, poster, du]);

  const dot = drawn && at !== null ? drawn.pts[Math.round(Math.min(1, Math.max(0, at)) * (drawn.pts.length - 1))] : null;
  const showTiles = drawn && failed < 3;
  return (
    <div ref={box} className={`cx-map ${showTiles ? "tiles" : ""} ${poster ? "mode" : ""} ${sat ? "sat" : ""}`} style={{ height }}>
      {drawn && (
        <>
          {showTiles && (
            <div className="cx-tiles" aria-hidden>
              {drawn.tiles.map((t) => (
                <img key={`${dark}-${sat}-${t.z}-${t.x}-${t.y}-${t.left}`} src={tileSrc(t, dark, sat)} alt="" width={TILE} height={TILE} loading="lazy" decoding="async" draggable={false}
                  style={{ left: t.left, top: t.top }} onError={() => setFailed((n) => n + 1)} />
              ))}
            </div>
          )}
          {poster ? (
            <svg width={drawn.view.width} height={drawn.view.height} viewBox={`0 0 ${drawn.view.width} ${drawn.view.height}`} role="img" aria-label={`Route of ${activity.name}`}>
              <path d={drawn.full} fill="none" stroke="var(--act)" strokeOpacity=".22" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
              {drawn.segs.map((sg, i) => (
                <path key={i} className="m-route" pathLength={1} style={{ animationDelay: `${0.2 + (i * 1.2) / drawn.segs.length}s`, animationDuration: `${Math.max(0.03, 1.2 / drawn.segs.length)}s` }} d={sg.d} fill="none" stroke={`color-mix(in srgb, var(--act) ${45 + Math.round(sg.heat * 0.55)}%, #FFFFFF)`} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              ))}
              {drawn.marks.map((m) => <circle key={m.label} cx={m.x} cy={m.y} r="3.5" fill="var(--act)" stroke="#FFFFFF" strokeWidth="1.5" />)}
              {drawn.marks.filter((_, j, all) => all.length <= 3 || j === Math.floor(all.length / 3) - 1 || j === Math.floor((2 * all.length) / 3) - 1 || j === all.length - 1).map((m) => {
                const label = `${m.label} ${activity.sport === "swim" ? "km" : du}`;
                const w = 14 + label.length * 6.4;
                const left = m.x + 10 + w > drawn.view.width - 8;
                return (
                  <g key={`c${m.label}`} transform={`translate(${(left ? m.x - 10 - w : m.x + 10).toFixed(1)} ${(m.y - 12).toFixed(1)})`}>
                    <rect width={w} height="24" rx="12" fill="rgba(17,28,48,.78)" stroke="rgba(255,255,255,.22)" />
                    <text x={w / 2} y="16" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#FFFFFF" fontFamily="var(--num)">{label}</text>
                  </g>
                );
              })}
              {!drawn.loop && <circle cx={drawn.start[0]} cy={drawn.start[1]} r="6.5" fill="#0D0F13" stroke="#FFFFFF" strokeWidth="3" />}
              <g transform={`translate(${(drawn.loop ? drawn.start : drawn.end)[0].toFixed(1)} ${(drawn.loop ? drawn.start : drawn.end)[1].toFixed(1)})`}>
                <circle r="17" fill="var(--act)" fillOpacity=".22" />
                <circle r="9" fill="var(--act)" stroke="#FFFFFF" strokeWidth="3" />
              </g>
              {dot && (
                <g transform={`translate(${dot[0].toFixed(1)} ${dot[1].toFixed(1)})`}>
                  <circle r="13" fill="#FFFFFF" fillOpacity=".18" />
                  <circle r="6.5" fill="#FFFFFF" stroke="#0D0F13" strokeWidth="2.5" />
                </g>
              )}
            </svg>
          ) : (
            <svg width={drawn.view.width} height={drawn.view.height} viewBox={`0 0 ${drawn.view.width} ${drawn.view.height}`} role="img" aria-label={`Route of ${activity.name}`}>
              <path d={drawn.full} fill="none" stroke={dark ? "#0B1020" : "#FFFFFF"} strokeOpacity=".9" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              {drawn.segs.map((s, i) => (
                <path key={i} className="m-route" pathLength={1} style={{ animationDelay: `${0.2 + (i * 1.2) / drawn.segs.length}s`, animationDuration: `${Math.max(0.03, 1.2 / drawn.segs.length)}s` }} d={s.d} fill="none" stroke={`color-mix(in srgb, var(--viz-2) ${s.heat}%, var(--viz-1))`} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              ))}
              {drawn.marks.map((m) => (
                <g key={m.label} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`}>
                  <circle r="9" fill="var(--card)" stroke="var(--line2)" />
                  <text textAnchor="middle" dy="3.5" fontSize="9" fontWeight="700" fill="var(--text)" fontFamily="var(--num)">{m.label}</text>
                </g>
              ))}
              {!drawn.loop && <circle cx={drawn.end[0]} cy={drawn.end[1]} r="7" fill="var(--crit)" stroke="var(--card)" strokeWidth="3" />}
              <circle cx={drawn.start[0]} cy={drawn.start[1]} r="7" fill="var(--good)" stroke="var(--card)" strokeWidth="3" />
              {dot && (
                <g transform={`translate(${dot[0].toFixed(1)} ${dot[1].toFixed(1)})`}>
                  <circle r="13" fill="var(--text)" fillOpacity=".12" />
                  <circle r="6.5" fill="var(--text)" stroke="var(--card)" strokeWidth="2.5" />
                </g>
              )}
            </svg>
          )}
        </>
      )}
      {modes.length > 1 && (
        <div className="cx-map-modes" role="group" aria-label="Colour the route by">
          {modes.map((m) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m === "pace" ? (activity.sport === "ride" ? "Speed" : "Pace") : m === "hr" ? "Heart rate" : "Hills"}</button>)}
        </div>
      )}
      <div className="cx-map-key">
        <span><i style={{ background: poster ? (drawn?.loop ? "var(--act)" : "#FFFFFF") : "var(--good)" }} />Start{drawn?.loop ? " / finish" : ""}</span>
        {drawn && !drawn.loop && <span><i style={{ background: poster ? "var(--act)" : "var(--crit)" }} />Finish</span>}
        {drawn?.range && (
          <span className="cx-heat">
            <b className="num">{mapLabel(mode, drawn.range[0], activity, du)}</b><i /><b className="num">{mapLabel(mode, drawn.range[1], activity, du)}</b>
          </span>
        )}
      </div>
      {showTiles && SATELLITE_ON && (
        <div className={`cx-map-sat ${poster ? "mode" : ""}`} role="group" aria-label="Map style">
          <button className={!sat ? "on" : ""} aria-pressed={!sat} onClick={() => setSat(false)}>Map</button>
          <button className={sat ? "on" : ""} aria-pressed={sat} onClick={() => setSat(true)}>Satellite</button>
        </div>
      )}
      {showTiles && <span className="cx-credit">{sat ? SAT_CREDIT : TILE_CREDIT}</span>}
    </div>
  );
}


/** Pace, heart rate or elevation against distance. Drag a finger or the mouse along it to read a point. */
export function ProfileChart({ activity }: { activity: Activity }) {
  const du = usePrefs().units.distance;
  const profile = activity.detail?.profile ?? [];
  const has: Record<Metric, boolean> = {
    pace: profile.length > 2,
    hr: profile.filter((p) => p.hr).length > profile.length / 2,
    ele: activity.sport !== "swim" && profile.filter((p) => p.ele !== undefined).length > profile.length / 2,
  };
  const options = (["pace", "hr", "ele"] as Metric[]).filter((m) => has[m]);
  const [metric, setMetric] = useState<Metric>(options[0] ?? "pace");
  const [at, setAt] = useState<number | null>(null);
  const series = useMemo(() => {
    if (metric === "pace") {
      const spm = paceSeries(profile);
      // Shown as speed so "up" always means "quicker"; the readout still says pace.
      return spm.map((v) => (Number.isFinite(v) && v > 0 ? 1 / v : NaN));
    }
    return profile.map((p) => (metric === "hr" ? p.hr ?? NaN : p.ele ?? NaN));
  }, [profile, metric]);
  if (!options.length) return null;

  const W = 600, H = 170, top = 14, bottom = 22;
  const vals = series.filter(Number.isFinite);
  let lo = metric === "pace" ? quantile(vals, 0.02) : Math.min(...vals);
  let hi = metric === "pace" ? quantile(vals, 0.98) : Math.max(...vals);
  if (hi - lo < (metric === "ele" ? 10 : metric === "hr" ? 10 : 0.1)) { const mid = (hi + lo) / 2; lo = mid - (metric === "pace" ? 0.1 : 5); hi = mid + (metric === "pace" ? 0.1 : 5); }
  const total = profile.at(-1)?.m || 1;
  const x = (m: number) => (m / total) * W;
  const y = (v: number) => top + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - top - bottom);
  const pts = profile.map((p, i) => (Number.isFinite(series[i]!) ? [x(p.m), y(series[i]!)] as const : null)).filter((p): p is readonly [number, number] => !!p);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const area = pts.length ? `${line}L${pts.at(-1)![0].toFixed(1)} ${H - bottom}L${pts[0]![0].toFixed(1)} ${H - bottom}Z` : "";
  const colour = metric === "pace" ? "var(--viz-1)" : metric === "hr" ? "var(--viz-2)" : "var(--viz-3)";
  const ticks = Array.from({ length: 5 }, (_, k) => (total * k) / 4);
  const p = at !== null ? profile[at] : null;
  const fmt = (i: number) => {
    const v = series[i]!;
    if (!Number.isFinite(v)) return "–";
    if (metric === "pace") return formatPace(1000, 1000 / v, activity.sport, du);
    return metric === "hr" ? `${Math.round(v)} bpm` : `${Math.round(v)} m`;
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setAt(Math.round(f * (profile.length - 1)));
  };
  const avgLabel = metric === "pace" ? formatPace(activity.metres, activity.movingSeconds, activity.sport, du) : metric === "hr" ? (activity.avgHr ? `${activity.avgHr} bpm avg` : "") : `${activity.elevationGainM ?? 0} m climbed`;
  return (
    <div className="card cx-chart">
      <div className="sect" style={{ marginBottom: 6 }}>
        <div className="chips">
          {options.map((m) => <button key={m} className={`chip ${metric === m ? "on" : ""}`} onClick={() => setMetric(m)}>{m === "pace" ? (activity.sport === "ride" ? "Speed" : "Pace") : m === "hr" ? "Heart rate" : "Elevation"}</button>)}
        </div>
        <span className="num small" style={{ fontWeight: 700 }}>{p ? `${fmt(at!)} · ${distanceFrom(p.m, du).toFixed(2)} ${du}` : avgLabel}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setAt(null)} role="img" aria-label={`${metric === "pace" ? "Pace" : metric === "hr" ? "Heart rate" : "Elevation"} over the distance`}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={top + f * (H - top - bottom)} y2={top + f * (H - top - bottom)} stroke="var(--line)" strokeDasharray="3 5" />)}
        <path d={area} fill={colour} fillOpacity=".1" />
        <path d={line} fill="none" stroke={colour} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {ticks.map((m, k) => <text key={k} x={Math.min(W - 2, Math.max(2, x(m)))} y={H - 6} fontSize="11" fill="var(--text3)" textAnchor={k === 0 ? "start" : k === 4 ? "end" : "middle"} fontFamily="var(--num)">{distanceFrom(m, du).toFixed(distanceFrom(m, du) < 10 ? 1 : 0)} {du}</text>)}
        {p && Number.isFinite(series[at!]!) && (
          <g>
            <line x1={x(p.m)} x2={x(p.m)} y1={top - 6} y2={H - bottom} stroke="var(--text2)" strokeWidth="1" />
            <circle cx={x(p.m)} cy={y(series[at!]!)} r="5" fill={colour} stroke="var(--card)" strokeWidth="2" />
          </g>
        )}
      </svg>
    </div>
  );
}

type Panel = { key: Metric; label: string; colour: string; h: number; series: number[]; lo: number; hi: number; ticks: number[]; fmt: (v: number) => string; avg?: number; avgLabel?: string };


/**
 * The whole activity on one scrubbable sheet: pace (quicker is up), heart rate over its zones, and
 * elevation, stacked on the same distance line with real axes and the average marked. One finger moves a
 * crosshair through all three, reads every number at that point and moves the dot on the map (`onAt`).
 */
export function RunAnalysis({ activity, onAt }: { activity: Activity; onAt?: (f: number | null) => void }) {
  const du = usePrefs().units.distance;
  const profile = activity.detail?.profile ?? [];
  const [at, setAtRaw] = useState<number | null>(null);
  const setAt = (i: number | null) => { setAtRaw(i); onAt?.(i === null ? null : i / Math.max(1, profile.length - 1)); };
  const ride = activity.sport === "ride";
  const panels = useMemo((): Panel[] => {
    if (profile.length < 3) return [];
    const out: Panel[] = [];
    const spm = paceSeries(profile);
    // Speed in m/s, so a quicker stretch draws higher; the axis and readout still say pace.
    const speed = spm.map((v) => (Number.isFinite(v) && v > 0 ? 1 / v : NaN));
    const sv = speed.filter(Number.isFinite);
    if (sv.length > 2) {
      let lo = quantile(sv, 0.03), hi = quantile(sv, 0.98);
      if (hi - lo < 0.2) { lo -= 0.1; hi += 0.1; }
      const pad = (hi - lo) * 0.12;
      const avg = activity.movingSeconds ? activity.metres / activity.movingSeconds : undefined;
      const fmt = (v: number) => formatPace(1000, 1000 / v, activity.sport, du).replace(/ \S*$/, "");
      // Ticks on round paces (every 10, 15, 30 or 60 s per km or mile), or round speeds on a ride.
      const per = activity.sport === "swim" ? 100 : metresPer(du);
      const toSpeed = 3600 / metresPer(du);
      const ticks = ride ? niceTicks((lo - pad) * toSpeed, (hi + pad) * toSpeed, 3).map((v) => v / toSpeed) : (() => {
        const slowS = per / (lo - pad), fastS = per / (hi + pad);
        const step = [10, 15, 30, 60, 120].find((k) => (slowS - fastS) / k <= 3.5) ?? 300;
        const out: number[] = [];
        for (let t = Math.ceil(fastS / step) * step; t <= slowS; t += step) out.push(per / t);
        return out;
      })();
      out.push({ key: "pace", label: ride ? `Speed ${speedUnit(du)}` : `Pace ${activity.sport === "swim" ? "/100 m" : `/${du}`}`, colour: "var(--viz-1)", h: 96, series: speed, lo: lo - pad, hi: hi + pad, ticks, fmt, avg, avgLabel: avg ? `avg ${fmt(avg)}` : undefined });
    }
    const hr = profile.map((p) => p.hr ?? NaN);
    const hv = hr.filter(Number.isFinite);
    if (hv.length > profile.length / 2) {
      const lo = Math.floor((Math.min(...hv) - 6) / 10) * 10, hi = Math.ceil((Math.max(...hv) + 4) / 10) * 10;
      out.push({ key: "hr", label: "Heart rate bpm", colour: "var(--viz-2)", h: 96, series: hr, lo, hi, ticks: niceTicks(lo, hi, 3), fmt: (v) => String(Math.round(v)), avg: activity.avgHr, avgLabel: activity.avgHr ? `avg ${activity.avgHr}` : undefined });
    }
    const ele = profile.map((p) => p.ele ?? NaN);
    const ev = ele.filter(Number.isFinite);
    if (activity.sport !== "swim" && ev.length > profile.length / 2) {
      const mn = Math.min(...ev), mx = Math.max(...ev);
      const span = Math.max(20, mx - mn);
      const lo = Math.floor((mn - span * 0.15) / 5) * 5, hi = Math.ceil((mn + span * 1.1) / 5) * 5;
      out.push({ key: "ele", label: "Elevation m", colour: "var(--viz-3)", h: 70, series: ele, lo, hi, ticks: niceTicks(lo, hi, 2), fmt: (v) => String(Math.round(v)) });
    }
    return out;
  }, [profile, activity, ride, du]);
  if (!panels.length) return null;

  const W = 340, left = 2, right = 34, gap = 22, head = 16, axis = 18;
  const total = profile.at(-1)?.m || 1;
  const x = (m: number) => left + (m / total) * (W - left - right);
  const tops: number[] = [];
  let yAt = 0;
  for (const pn of panels) { tops.push(yAt + head); yAt += head + pn.h + gap; }
  const H = yAt - gap + axis;
  const yOf = (pn: Panel, top: number, v: number) => top + (1 - (Math.min(pn.hi, Math.max(pn.lo, v)) - pn.lo) / (pn.hi - pn.lo)) * pn.h;
  const p = at !== null ? profile[at] : null;
  const um = activity.sport === "swim" ? 1000 : metresPer(du);
  const kmStep = activity.sport === "swim" ? 100 : (ride ? 5 : total > 15 * um ? 5 : total > 6 * um ? 2 : 1) * um;
  const kms = Array.from({ length: Math.floor(total / kmStep) }, (_, k) => (k + 1) * kmStep).filter((m) => m < total - kmStep * 0.3);
  const maxHr = activity.detail?.zonesMaxHr;
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    const m = Math.min(1, Math.max(0, (fx - left) / (W - left - right))) * total;
    let i = 0;
    while (i < profile.length - 1 && profile[i + 1]!.m <= m) i++;
    setAt(i);
  };
  const readout = (pn: Panel) => (p ? (Number.isFinite(pn.series[at!]!) ? pn.fmt(pn.series[at!]!) : "–") : pn.avg !== undefined ? pn.fmt(pn.avg) : "–");
  const distText = (m: number) => (activity.sport === "swim" ? `${Math.round(m)} m` : `${distanceFrom(m, du).toFixed(2)} ${du}`);
  const pct = p ? (x(p.m) / W) * 100 : 0;
  return (
    <div className="card cx-analysis">
      <div className="cx-readout">
        <div><span>Dist</span><b className="num">{p ? (activity.sport === "swim" ? `${Math.round(p.m)} m` : `${distanceFrom(p.m, du).toFixed(2)} ${du}`) : "–"}</b></div>
        <div><span>Time</span><b className="num">{p ? formatDuration(p.s) : "–"}</b></div>
        {panels.map((pn) => <div key={pn.key}><span>{!p && pn.avg !== undefined ? "Avg " : ""}{pn.key === "pace" ? (ride ? "speed" : "pace") : pn.key === "hr" ? "HR" : "Elev"}</span><b className="num">{readout(pn)}</b></div>)}
      </div>
      {!p && <div className="tiny" style={{ marginTop: -2 }}>Drag across the charts to read any point. The dot on the map follows.</div>}
      <div className="tc-plot" style={{ padding: "12px 10px 4px" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg tc-svg" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setAt(null)} role="img"
        aria-label={`${panels.map((pn) => pn.label.split(" ")[0]).join(", ")} over the distance`}>
        {panels.map((pn, k) => {
          const top = tops[k]!;
          const pts = profile.map((q, i) => (Number.isFinite(pn.series[i]!) ? [x(q.m), yOf(pn, top, pn.series[i]!)] as const : null)).filter((q): q is readonly [number, number] => !!q);
          const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
          const base = top + pn.h;
          const area = pts.length ? `${line}L${pts.at(-1)![0].toFixed(1)} ${base}L${pts[0]![0].toFixed(1)} ${base}Z` : "";
          const ticks = pn.ticks;
          return (
            <g key={pn.key}>
              <text x={left} y={top - 5} fontSize="10.5" fill="var(--text3)"><tspan fontWeight="800" letterSpacing=".08em" fill="var(--text)">{pn.label.split(" ")[0]!.toUpperCase()}</tspan> {pn.label.split(" ").slice(1).join(" ")}</text>
              {pn.key === "hr" && maxHr && [0.6, 0.7, 0.8, 0.9].map((f, z) => {
                const yHi = yOf(pn, top, maxHr * (z === 3 ? 1.2 : f + 0.1)), yLo = yOf(pn, top, maxHr * f);
                return yLo - yHi > 1 ? (
                  <g key={z}>
                    <rect x={left} width={W - left - right} y={yHi} height={yLo - yHi} fill={ZONE_COLOURS[z + 1]} opacity=".1" />
                    {yLo - yHi > 14 && <text x={left + 3} y={yLo - 3} fontSize="9" fill="var(--text3)" fontFamily="var(--num)">Z{z + 2}</text>}
                  </g>
                ) : null;
              })}
              {ticks.map((v) => (
                <g key={v}>
                  <line x1={left} x2={W - right} y1={yOf(pn, top, v)} y2={yOf(pn, top, v)} stroke="var(--line)" />
                  <text x={W - right + 4} y={yOf(pn, top, v) + 3.5} fontSize="10" fill="var(--text3)" fontFamily="var(--num)">{pn.key === "pace" ? pn.fmt(v) : Math.round(v)}</text>
                </g>
              ))}
              {kms.map((m) => <line key={m} x1={x(m)} x2={x(m)} y1={top} y2={base} stroke="var(--line)" strokeDasharray="2 3" />)}
              <path d={area} fill={pn.colour} fillOpacity={pn.key === "ele" ? 0.22 : 0.08} />
              <path d={line} fill="none" stroke={pn.colour} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
              {pn.avg !== undefined && pn.avgLabel && (
                <g className="tc-avg">
                  <line x1={left} x2={W - right} y1={yOf(pn, top, pn.avg)} y2={yOf(pn, top, pn.avg)} />
                  <g transform={`translate(${W - right - pn.avgLabel.length * 6 - 14} ${yOf(pn, top, pn.avg) - 9})`}>
                    <rect className="tc-chip" width={pn.avgLabel.length * 6 + 12} height="18" rx="9" />
                    <text x="6" y="12.5">{pn.avgLabel.toUpperCase()}</text>
                  </g>
                </g>
              )}
              <line x1={left} x2={W - right} y1={base} y2={base} stroke="var(--line2)" />
              {p && Number.isFinite(pn.series[at!]!) && <circle cx={x(p.m)} cy={yOf(pn, top, pn.series[at!]!)} r="4.5" fill={pn.colour} stroke="var(--card)" strokeWidth="2" />}
            </g>
          );
        })}
        {[0, ...kms.filter((m) => m < total - kmStep * 0.9), total].map((m, k, all) => (
          <text key={k} x={x(m)} y={H - 4} fontSize="10" fill="var(--text3)" textAnchor={k === 0 ? "start" : k === all.length - 1 ? "end" : "middle"} fontFamily="var(--num)">
            {k === all.length - 1 ? (activity.sport === "swim" ? `${Math.round(m)} m` : `${distanceFrom(m, du).toFixed(1)} ${du}`) : activity.sport === "swim" ? Math.round(m) : Math.round(m / um)}
          </text>
        ))}
        {p && <line x1={x(p.m)} x2={x(p.m)} y1={tops[0]! - 4} y2={H - axis} stroke="var(--text)" strokeWidth="1" opacity=".6" />}
      </svg>
      {p && <ChartPill left={`clamp(90px, ${pct}%, calc(100% - 90px))`} value={distText(p.m)} sub={[formatDuration(p.s), ...panels.map((pn) => Number.isFinite(pn.series[at!]!) ? `${pn.fmt(pn.series[at!]!)}${pn.key === "hr" ? " bpm" : pn.key === "ele" ? " m" : ""}` : null).filter(Boolean)].join(" · ")} />}
      </div>
    </div>
  );
}

/** This session's load beside the client's usual for the sport: two bars on one scale and the difference. */
export function LoadCompare({ load, usual, pct, sportName }: { load: number; usual: number; pct: number; sportName: string }) {
  const max = Math.max(load, usual) || 1;
  const state = pct > 30 ? "var(--warn)" : pct < -30 ? "var(--text2)" : "var(--good)";
  return (
    <div className="card cx-load">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <div><div className="eyebrow">Session load</div><b className="num" style={{ fontSize: 26 }}>{load}</b></div>
        <span className="cx-load-pct" style={{ color: state }}>{pct === 0 ? "Same as usual" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}% vs your usual ${sportName}`}</span>
      </div>
      <div className="cx-load-bars">
        <span className="tiny">This one</span><div><i style={{ width: `${(load / max) * 100}%`, background: "var(--viz-2)" }} /></div><b className="num small">{load}</b>
        <span className="tiny">Usual</span><div><i style={{ width: `${(usual / max) * 100}%`, background: "var(--viz-1)" }} /></div><b className="num small">{usual}</b>
      </div>
      <div className="tiny">Load is moving minutes × how hard it felt. Usual is the average of the last eight weeks.</div>
    </div>
  );
}

/**
 * Splits as a chart: one bar per km (100 m in the pool, 5 km on a ride), taller the quicker it was, the
 * quickest picked out, the average marked, and the climb or drop of each split in a strip underneath.
 * Tap or drag to read a split.
 */
export function SplitsChart({ activity }: { activity: Activity }) {
  const du = usePrefs().units.distance;
  const splits: Split[] = useMemo(() => splitsIn(activity, du), [activity, du]);
  const [at, setAt] = useState<number | null>(null);
  if (splits.length < 2) return null;
  const full = (sp: Split) => sp.metres >= (splits[0]?.metres ?? 0) * 0.9;
  const speed = (sp: Split) => sp.metres / Math.max(1, sp.seconds);
  const sp = splits.map(speed);
  const fullSp = splits.filter(full).map(speed);
  const top = Math.max(...sp), low = Math.min(...sp);
  const floor = Math.max(0, low - (top - low) * 0.9 - top * 0.02);
  const avg = activity.movingSeconds ? activity.metres / activity.movingSeconds : undefined;
  const best = Math.max(...fullSp);
  const ele = splits.some((x) => x.elevationM !== undefined);
  const maxEle = Math.max(4, ...splits.map((x) => Math.abs(x.elevationM ?? 0)));
  const W = 340, barH = 110, eleH = ele ? 34 : 0, labelH = 16, axis = 16, right = 2;
  const H = labelH + barH + (ele ? 10 + eleH : 0) + axis;
  const col = (W - right) / splits.length;
  const bw = Math.min(26, col * 0.68);
  const y = (v: number) => labelH + barH - ((v - floor) / (top - floor)) * barH;
  const short = (x: Split) => formatPace(x.metres, x.seconds, activity.sport, du).replace(/ \S*$/, "");
  const fmtSpeed = (v: number) => formatPace(1000, 1000 / v, activity.sport, du).replace(/ \S*$/, "");
  const every = splits.length > 14 ? Math.ceil(splits.length / 10) : 1;
  const shown = at !== null ? splits[at]! : null;
  const unit = activity.sport === "swim" ? "100 m" : activity.sport === "row" ? "500 m" : activity.sport === "ride" ? `5 ${du}` : du;
  const name = (x: Split) => (full(x) ? `${unit === "km" ? "Km" : unit === "mi" ? "Mile" : unit} ${x.n}` : `Last ${activity.sport === "swim" || activity.sport === "row" ? `${x.metres} m` : `${distanceFrom(x.metres, du).toFixed(2)} ${du}`}`);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(splits.length - 1, Math.floor((((e.clientX - r.left) / r.width) * W) / col))));
  };
  const eleMid = labelH + barH + 10 + eleH / 2;
  return (
    <div className="card cx-analysis">
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <span className="tiny">{shown ? name(shown) : `${splits.length} splits · tap one`}</span>
        <span className="num small" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
          {shown ? `${formatPace(shown.metres, shown.seconds, activity.sport, du)}${shown.avgHr ? ` · ${shown.avgHr} bpm` : ""}${shown.elevationM !== undefined ? ` · ${shown.elevationM > 0 ? "+" : ""}${shown.elevationM} m` : ""}` : avg ? `avg ${formatPace(activity.metres, activity.movingSeconds, activity.sport, du)}` : ""}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} role="img" aria-label={`Splits: ${splits.map(short).join(", ")}`}>
        <line x1="0" x2={W} y1={labelH + barH} y2={labelH + barH} stroke="var(--line2)" />
        {avg !== undefined && avg > floor && <line x1="0" x2={W} y1={y(avg)} y2={y(avg)} stroke="var(--text2)" strokeDasharray="4 4" />}
        {splits.map((x, i) => {
          const cx = i * col + col / 2;
          const v = sp[i]!;
          const quick = full(x) && v === best;
          const dim = at !== null && at !== i;
          return (
            <g key={x.n} opacity={dim ? 0.45 : 1}>
              <rect x={cx - bw / 2} y={y(v)} width={bw} height={labelH + barH - y(v)} rx="3" fill={quick ? "var(--viz-2)" : "var(--viz-1)"} fillOpacity={full(x) ? 1 : 0.5} />
              {(i % every === 0 || quick) && <text x={cx} y={y(v) - 4} fontSize="9.5" fontWeight="700" fill="var(--text)" textAnchor="middle" fontFamily="var(--num)">{fmtSpeed(v)}</text>}
              {ele && x.elevationM !== undefined && x.elevationM !== 0 && (
                <rect x={cx - bw / 2} width={bw} y={x.elevationM > 0 ? eleMid - (x.elevationM / maxEle) * (eleH / 2) : eleMid} height={Math.max(1.5, (Math.abs(x.elevationM) / maxEle) * (eleH / 2))} rx="2" fill="var(--viz-3)" fillOpacity={x.elevationM > 0 ? 0.9 : 0.45} />
              )}
              {(i % every === 0) && <text x={cx} y={H - 3} fontSize="10" fill={at === i ? "var(--text)" : "var(--text3)"} textAnchor="middle" fontFamily="var(--num)">{full(x) ? x.n : "+"}</text>}
            </g>
          );
        })}
        {ele && <line x1="0" x2={W} y1={eleMid} y2={eleMid} stroke="var(--line)" />}
      </svg>
      <div className="rc-legend tiny">
        <span><i style={{ background: "var(--viz-1)" }} />{activity.sport === "ride" ? "Speed" : "Pace"} per {unit}</span>
        <span><i style={{ background: "var(--viz-2)" }} />Quickest</span>
        {avg !== undefined && <span><i className="rc-dash-key" style={{ margin: 0 }} />Average</span>}
        {ele && <span><i style={{ background: "var(--viz-3)" }} />Climb (up) / drop (down)</span>}
      </div>
    </div>
  );
}

/** One row per split; the bar is longer the quicker it was, and the quickest is picked out. */
export function SplitsTable({ activity }: { activity: Activity }) {
  const du = usePrefs().units.distance;
  const splits: Split[] = splitsIn(activity, du);
  if (!splits.length) return null;
  const per = (s: Split) => s.seconds / Math.max(1, s.metres);
  const full = splits.filter((s) => s.metres >= (splits[0]?.metres ?? 0) * 0.9);
  const best = full.length ? Math.min(...full.map(per)) : 0;
  const worst = full.length ? Math.max(...full.map(per)) : 0;
  const unit = activity.sport === "swim" ? "100 m" : activity.sport === "row" ? "500 m" : activity.sport === "ride" ? `5 ${du}` : du;
  const ele = splits.some((s) => s.elevationM !== undefined);
  return (
    <div className={`card flat cx-splits ${ele ? "" : "no-ele"}`}>
      <div className="cx-split cx-split-head"><span>{unit === "km" ? "Km" : unit === "mi" ? "Mile" : unit}</span><span>{activity.sport === "ride" ? "Speed" : "Pace"}</span><span /><span>HR</span>{ele && <span>Elev</span>}</div>
      {splits.map((s) => {
        const quickest = per(s) === best && s.metres >= (splits[0]?.metres ?? 0) * 0.9;
        const w = worst > best ? 35 + 65 * ((worst - per(s)) / (worst - best)) : 100;
        return (
          <div key={s.n} className={`cx-split ${quickest ? "best" : ""}`}>
            <span className="num">{s.metres < (splits[0]?.metres ?? 0) * 0.9 ? (activity.sport === "swim" || activity.sport === "row" ? `${s.metres} m` : distanceFrom(s.metres, du).toFixed(2)) : s.n}</span>
            <span className="num">{formatPace(s.metres, s.seconds, activity.sport, du).replace(/ \S*$/, "")}</span>
            <span className="cx-split-bar"><i style={{ width: `${Math.max(8, Math.min(100, w))}%` }} /></span>
            <span className="num">{s.avgHr ?? "–"}</span>
            {ele && <span className="num">{s.elevationM === undefined ? "–" : `${s.elevationM > 0 ? "+" : ""}${s.elevationM}`}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Easy to max: a single-hue light-to-dark ramp, since zones are ordered intensity, not categories. */
export const ZONE_COLOURS = ["color-mix(in srgb, var(--viz-2) 25%, var(--bg2))", "color-mix(in srgb, var(--viz-2) 45%, var(--bg2))", "color-mix(in srgb, var(--viz-2) 65%, var(--bg2))", "color-mix(in srgb, var(--viz-2) 85%, var(--bg2))", "var(--viz-2)"];

export function HrZones({ activity }: { activity: Activity }) {
  const z = activity.detail?.hrZones;
  if (!z) return null;
  const total = z.reduce((a, b) => a + b, 0) || 1;
  const maxZ = Math.max(...z);
  return (
    <div className="card cx-zones">
      <div className="cx-zone-strip">{z.map((s, i) => s > 0 && <i key={i} style={{ flexGrow: s, background: ZONE_COLOURS[i] }} />)}</div>
      {[...z].map((s, i) => ({ s, i })).reverse().map(({ s, i }) => (
        <div key={i} className="cx-zone">
          <span className="cx-zone-name"><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, marginRight: 6, background: ZONE_COLOURS[i] }} /><b style={{ color: "var(--text)" }}>Z{i + 1}</b> {HR_ZONES[i]}</span>
          <span className="cx-zone-bar"><i style={{ width: `${(s / (maxZ || 1)) * 100}%`, background: ZONE_COLOURS[i] }} /></span>
          <span className="num small">{formatDuration(s)}</span>
          <span className="num tiny" style={{ width: 34, textAlign: "right" }}>{Math.round((s / total) * 100)}%</span>
        </div>
      ))}
      {activity.detail?.zonesMaxHr && <div className="tiny" style={{ marginTop: 8 }}>Zones from a max heart rate of {activity.detail.zonesMaxHr} bpm.</div>}
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Distance per week, this week in orange. Bars are labelled with the Monday; the month shows where it changes. */
export function WeekBars({ weeks, unit = "km" }: { weeks: { week: Date; metres: number }[]; unit?: "km" | "mi" | "m" }) {
  const max = Math.max(1, ...weeks.map((w) => w.metres));
  const label = (m: number) => (unit === "m" ? `${Math.round(m).toLocaleString("en-GB")}` : distanceFrom(m, unit) >= 100 ? distanceFrom(m, unit).toFixed(0) : distanceFrom(m, unit).toFixed(1));
  const axis = (m: number) => (unit === "m" ? `${Math.round(m / 1000)}k` : `${Math.round(distanceFrom(m, unit))}`);
  const [sel, setSel] = useState<number | null>(null);
  const pick = sel ?? weeks.length - 1;
  const chosen = weeks[pick];
  const active = weeks.filter((w) => w.metres > 0);
  const avg = active.length ? active.reduce((a, w) => a + w.metres, 0) / active.length : 0;
  const weekName = (w: { week: Date }) => `Week of ${w.week.getDate()} ${MONTHS[w.week.getMonth()]}`;
  const vsAvg = chosen && avg ? Math.round(((chosen.metres - avg) / avg) * 100) : null;
  return (
    <div className="tc">
      {chosen && <ChartReading value={label(chosen.metres)} unit={unit} sub={<>
        <span>{pick === weeks.length - 1 ? "This week" : weekName(chosen)}</span>
        {vsAvg !== null && chosen.metres > 0 && <ChartDelta good={vsAvg === 0 ? null : vsAvg > 0}>{vsAvg > 0 ? "+" : vsAvg < 0 ? "−" : "±"}{Math.abs(vsAvg)}% vs average</ChartDelta>}
      </>} />}
      <BarChart label={`Distance per week, last ${weeks.length} weeks`} selected={pick} onSelect={setSel} format={axis}
        callout={chosen ? `${label(chosen.metres)} ${unit}` : undefined}
        avg={active.length > 1 ? avg : null}
        bars={weeks.map((w, i) => ({
          key: w.week.toISOString(),
          label: i === weeks.length - 1 ? "Now" : `${w.week.getDate()} ${MONTHS[w.week.getMonth()]}`,
          segments: [{ value: w.metres, colour: i === pick ? "var(--act)" : "var(--data)" }],
        }))} />
      <ChartStats items={[
        { label: "Average", value: active.length ? label(avg) : "–" },
        { label: "Best week", value: label(max === 1 && !active.length ? 0 : max) },
        { label: "Active weeks", value: `${active.length}/${weeks.length}` },
        { label: "Total", value: label(weeks.reduce((a, w) => a + w.metres, 0)) },
      ]} />
    </div>
  );
}

/**
 * The training calendar: one square per day for the last weeks, Monday first, darker the longer they moved.
 * Tap a day to read it.
 */
export function TrainingCalendar({ weeks, unit = "km" }: { weeks: CalendarDay[][]; unit?: "km" | "mi" | "m" }) {
  const days = weeks.flat();
  const today = [...days].reverse().find((d) => !d.future);
  const [sel, setSel] = useState<string | null>(null);
  const shown = days.find((d) => d.date === sel) ?? today;
  const past = days.filter((d) => !d.future);
  const active = past.filter((d) => d.count > 0);
  let streak = 0;
  for (let i = past.length - 1; i >= 0 && past[i]!.count > 0; i--) streak++;
  const dist = (m: number) => (unit === "m" ? `${Math.round(m).toLocaleString("en-GB")} m` : `${distanceFrom(m, unit).toFixed(1)} ${unit}`);
  const name = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const monthOf = (w: CalendarDay[]) => { const d = new Date(`${w[0]!.date}T12:00:00`); return d.getDate() <= 7 ? MONTHS[d.getMonth()] : ""; };
  return (
    <div className="tc">
      {shown && <ChartReading value={shown.count ? `${shown.minutes}` : "Rest"} unit={shown.count ? "min" : undefined}
        sub={<><span>{shown === today && !sel ? `Today · ${name(shown.date)}` : name(shown.date)}</span>{shown.count > 0 && <span>{shown.count} {shown.count === 1 ? "session" : "sessions"}{shown.metres ? ` · ${dist(shown.metres)}` : ""}</span>}</>} />}
      <div className="tc-plot tc-cal" role="grid" aria-label={`Training calendar, last ${weeks.length} weeks`}>
        <div className="tc-cal-row head" role="row"><span />{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} role="columnheader">{d}</span>)}</div>
        {weeks.map((w) => (
          <div key={w[0]!.date} className="tc-cal-row" role="row">
            <span className="tc-cal-month">{monthOf(w)}</span>
            {w.map((d) => (
              <button key={d.date} type="button" role="gridcell" disabled={d.future}
                className={`tc-cal-day l${d.level}${d === today ? " today" : ""}${shown === d ? " on" : ""}`}
                aria-label={`${name(d.date)}: ${d.count ? `${d.minutes} min` : "rest"}`} onClick={() => setSel(d.date)} />
            ))}
          </div>
        ))}
        <div className="tc-cal-legend"><span>Less</span>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`tc-cal-day l${l}`} />)}<span>More</span></div>
      </div>
      <ChartStats items={[
        { label: "Active days", value: `${active.length}/${past.length}` },
        { label: "Streak", value: `${streak} ${streak === 1 ? "day" : "days"}` },
        { label: "Time", value: (() => { const m = active.reduce((a, d) => a + d.minutes, 0); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m} m`; })() },
      ]} />
    </div>
  );
}

/** A small route outline for list rows. */
export function RouteThumb({ activity, size = 48 }: { activity: Activity; size?: number }) {
  const route = activity.detail?.route;
  if (!route || route.length < 2) {
    return <div className={`cx-thumb s-${activity.sport}`} style={{ width: size, height: size }}><SportIcon sport={activity.sport} size={size * 0.46} /></div>;
  }
  const k = Math.cos((route[0]![0] * Math.PI) / 180);
  const xs = route.map((p) => p[1] * k);
  const ys = route.map((p) => -p[0]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1e-9);
  const s = 40 / span;
  const ox = (48 - (Math.max(...xs) - minX) * s) / 2;
  const oy = (48 - (Math.max(...ys) - minY) * s) / 2;
  const d = route.map((_, i) => `${i ? "L" : "M"}${(ox + (xs[i]! - minX) * s).toFixed(1)} ${(oy + (ys[i]! - minY) * s).toFixed(1)}`).join("");
  return (
    <div className={`cx-thumb s-${activity.sport}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" width={size} height={size}><path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  );
}
