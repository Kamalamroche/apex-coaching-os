import { HEALTH_BANDS, incomeGrowth, incomeMix, pounds, voiceClock, type BizMonth, type GlanceTile, type BizSource, type HealthBand, type HealthPart } from "@apex/core";
import { useEffect, useRef, useState } from "react";
import { Icons } from "./icons";
import { EditorialTitle, HeroBackdrop } from "./primitives";
import { COACH_BANNERS } from "./coachArt";
import "./business.css";
import { ChartDelta, ChartReading, ChartStats } from "./chartFrame";
import { BarChart } from "./BarChart";

/* Business dashboard, client health and chat tools, in the same poster language as Gym and Sessions.
   Colours come from the token set only: fees = action orange, packs = blue, programme sales = data cyan. */

const ART = COACH_BANNERS.business;

export function BusinessHero({ title, caption, pills }: { title: string; caption: string; pills: string[] }) {
  return (
    <div className="hero gy-hero bz-hero">
      <HeroBackdrop art={ART} word={null} />
      <div className="hero-top"><span className="gpill dim caps">Business</span></div>
      <div className="hero-body">
        <EditorialTitle as="h1" text={title} caption={caption} />
        {pills.length > 0 && <div className="gpills">{pills.map((p, i) => <span key={p} className="gpill num" style={{ ["--i" as string]: i }}>{p}</span>)}</div>}
      </div>
    </div>
  );
}

const SHORT = (pence: number) => (pence >= 100000 ? `£${(pence / 100000).toFixed(1)}k` : pounds(Math.round(pence / 100) * 100));

/** Six months of income, stacked: monthly fees, session packs, programme sales. */
const SOURCE_NAME = { fees: "Monthly fees", packs: "Session packs", sales: "Programmes" } as const;
const SOURCE_COLOUR = { fees: "var(--act)", packs: "var(--blue)", sales: "var(--data)" } as const;

/** Share of each income source as a ring, total in the middle. */
function SourceRing({ mix }: { mix: ReturnType<typeof incomeMix> }) {
  const total = mix.reduce((a, p) => a + p.pence, 0);
  const R = 34, C = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg viewBox="0 0 88 88" width="88" height="88" className="tc-ring" role="img" aria-label={mix.map((p) => `${SOURCE_NAME[p.key]} ${p.pct}%`).join(", ")}>
      <circle cx="44" cy="44" r={R} fill="none" stroke="var(--line)" strokeWidth="10" />
      {total > 0 && mix.filter((p) => p.pence > 0).map((p) => {
        const len = (p.pence / total) * C;
        const el = <circle key={p.key} cx="44" cy="44" r={R} fill="none" stroke={SOURCE_COLOUR[p.key]} strokeWidth="10" strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 44 44)" />;
        off += len;
        return el;
      })}
      <text x="44" y="42" textAnchor="middle" className="tc-ring-val">{SHORT(total)}</text>
      <text x="44" y="56" textAnchor="middle" className="tc-ring-sub">{"total"}</text>
    </svg>
  );
}

export function IncomeBars({ months }: { months: BizMonth[] }) {
  const max = Math.max(1, ...months.map((m) => m.totalPence));
  const [sel, setSel] = useState<number | null>(null);
  const pick = sel ?? months.length - 1;
  const chosen = months[pick];
  const paid = months.filter((m) => m.totalPence > 0);
  const avg = paid.length ? paid.reduce((a, m) => a + m.totalPence, 0) / paid.length : 0;
  const best = months.reduce((b, m) => (m.totalPence > (b?.totalPence ?? -1) ? m : b), months[0]);
  const mix = incomeMix(months);
  const growth = incomeGrowth(months);
  return (
    <div className="bz-income tc">
      {chosen && <ChartReading value={pounds(chosen.totalPence)} sub={<span>{pick === months.length - 1 ? `${chosen.label} so far` : chosen.label}{chosen.totalPence ? ` · fees ${SHORT(chosen.feesPence)} · packs ${SHORT(chosen.packsPence)} · programmes ${SHORT(chosen.salesPence)}` : ""}</span>} />}
      <BarChart label={`Income by month: ${months.map((m) => `${m.label} ${pounds(m.totalPence)}`).join(", ")}`} selected={pick} onSelect={setSel}
        format={SHORT} avg={paid.length > 1 ? avg : null} callout={chosen ? SHORT(chosen.totalPence) : undefined}
        bars={months.map((m) => ({
          key: m.key,
          label: m.label,
          segments: [
            { value: m.feesPence, colour: SOURCE_COLOUR.fees },
            { value: m.packsPence, colour: SOURCE_COLOUR.packs },
            { value: m.salesPence, colour: SOURCE_COLOUR.sales },
          ],
        }))} />
      <div className="tc-sources">
        <SourceRing mix={mix} />
        <div className="tc-key col">
          {mix.map((p) => <span key={p.key}><i style={{ background: SOURCE_COLOUR[p.key] }} />{SOURCE_NAME[p.key]}<b>{p.pct}%</b></span>)}
        </div>
      </div>
      <ChartStats items={[
        { label: "Average", value: paid.length ? SHORT(avg) : "–" },
        { label: best && best.totalPence ? `Best · ${best.label}` : "Best month", value: best && best.totalPence ? SHORT(max) : "–" },
        { label: "Months paid", value: `${paid.length}/${months.length}` },
        { label: "Growth", value: growth === null ? "–" : `${growth > 0 ? "+" : growth < 0 ? "−" : "±"}${Math.abs(growth)}%`, good: growth === null || growth === 0 ? null : growth > 0 },
      ]} />
    </div>
  );
}

/** New and lost clients each month, as two bars side by side. Tap a month to read it. */
export function ClientFlow({ months }: { months: BizMonth[] }) {
  const [sel, setSel] = useState<number | null>(null);
  const pick = sel ?? months.length - 1;
  const m = months[pick];
  if (!m) return null;
  const top = Math.max(1, ...months.map((x) => Math.max(x.newClients, x.lostClients)));
  const step = Math.max(1, Math.ceil(top / 3));
  const joined = months.reduce((a, x) => a + x.newClients, 0);
  const left = months.reduce((a, x) => a + x.lostClients, 0);
  const net = m.newClients - m.lostClients;
  const signedN = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}`;
  return (
    <div className="bz-flow-chart tc">
      <ChartReading value={signedN(net)} unit={Math.abs(net) === 1 ? "client" : "clients"} sub={<>
        <span>{pick === months.length - 1 ? `${m.label} so far` : m.label}</span>
        <ChartDelta good={net === 0 ? null : net > 0}>{m.newClients} joined · {m.lostClients} left</ChartDelta>
      </>} />
      <BarChart grouped label={months.map((x) => `${x.label}: ${x.newClients} joined, ${x.lostClients} left`).join("; ")} selected={pick} onSelect={setSel}
        format={(v) => `${Math.round(v)}`} ticks={[0, step, step * 2, step * 3]} height={150}
        callout={`${m.newClients} in · ${m.lostClients} out`}
        bars={months.map((x) => ({ key: x.key, label: x.label, segments: [{ value: x.newClients, colour: "var(--good)" }, { value: x.lostClients, colour: "var(--crit)" }] }))} />
      <div className="tc-key"><span><i style={{ background: "var(--good)" }} />Joined</span><span><i style={{ background: "var(--crit)" }} />Left</span></div>
      <ChartStats items={[
        { label: "Joined", value: joined },
        { label: "Left", value: left },
        { label: "Net", value: signedN(joined - left), good: joined === left ? null : joined > left },
        { label: "Kept", value: joined + left ? `${Math.round((1 - left / Math.max(1, joined + left)) * 100)}%` : "–" },
      ]} />
    </div>
  );
}

/** Where leads came from and how many became clients. */
export function SourceRows({ sources }: { sources: BizSource[] }) {
  const max = Math.max(1, ...sources.map((s) => s.leads));
  return (
    <ul className="bz-sources">
      {sources.map((s, i) => (
        <li key={s.source} style={{ ["--i" as string]: i }}>
          <div className="bz-src-top"><b>{s.label}</b><span className="num">{s.clients} of {s.leads} joined</span></div>
          <span className="bz-src-bar"><i className="lead" style={{ width: `${(s.leads / max) * 100}%` }} /><i className="won" style={{ width: `${(s.clients / max) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

const BAND_TONE: Record<HealthBand, string> = { new: "var(--text3)", good: "var(--good)", watch: "var(--warn)", low: "var(--crit)" };

/** A client's health: a small ring with the score, coloured by band. */
export function HealthBadge({ score, band, size = 40 }: { score: number | null; band: HealthBand; size?: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const pct = score === null ? 0 : score / 100;
  return (
    <span className="ch" style={{ width: size, height: size, ["--tone" as string]: BAND_TONE[band] }} aria-label={score === null ? "New client, no score yet" : `Health ${score} of 100, ${HEALTH_BANDS[band]}`} role="img">
      <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <circle cx="20" cy="20" r={r} className="ch-track" />
        {score !== null && <circle cx="20" cy="20" r={r} className="ch-fill" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 20 20)" />}
      </svg>
      <b className="num">{score === null ? "New" : score}</b>
    </span>
  );
}

/** "+6" / "−12" over a week, with a small arrow. Nothing when flat or unknown. */
export function HealthTrend({ trend }: { trend: number | null }) {
  if (trend === null || Math.abs(trend) < 3) return null;
  const up = trend > 0;
  const I = up ? Icons.up : Icons.down;
  return <span className={`ch-trend ${up ? "up" : "down"}`}><I width={13} height={13} />{up ? "+" : "−"}{Math.abs(trend)}</span>;
}

export function HealthBandPill({ band }: { band: HealthBand }) {
  return <span className={`ch-band b-${band}`}>{HEALTH_BANDS[band]}</span>;
}

/** What makes up the score: one thin bar per part, with the plain-words note. */
export function HealthParts({ parts }: { parts: HealthPart[] }) {
  return (
    <ul className="ch-parts">
      {parts.map((p, i) => (
        <li key={p.key} style={{ ["--i" as string]: i }}>
          <div className="ch-part-top"><b>{p.label}</b><span className="num">{Math.round(p.score * 100)}</span></div>
          <span className="gy-bar"><i style={{ width: `${Math.round(p.score * 100)}%`, background: BAND_TONE[p.score >= 0.75 ? "good" : p.score >= 0.5 ? "watch" : "low"], ["--i" as string]: i }} /></span>
          <small>{p.note}</small>
        </li>
      ))}
    </ul>
  );
}

/** A voice note bubble: play/pause, a progress line and the length. `load` fetches a playable link the first time. */
export function VoiceNote({ seconds, load, mine }: { seconds: number; load: () => Promise<string>; mine: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const toggle = async () => {
    if (playing) { audio.current?.pause(); return; }
    try {
      if (!audio.current) {
        const a = new Audio(await load());
        a.ontimeupdate = () => setPos(a.currentTime);
        a.onpause = () => setPlaying(false);
        a.onplay = () => setPlaying(true);
        a.onended = () => { setPlaying(false); setPos(0); };
        audio.current = a;
      }
      await audio.current.play();
    } catch {
      setFailed(true);
    }
  };
  const I = playing ? Icons.pause : Icons.play;
  return (
    <span className={`vn${mine ? " mine" : ""}`}>
      <button type="button" className="vn-play" onClick={() => void toggle()} aria-label={playing ? "Pause voice note" : "Play voice note"}><I width={16} height={16} /></button>
      <span className="vn-line"><i style={{ width: `${Math.min(100, (pos / Math.max(1, seconds)) * 100)}%` }} /></span>
      <span className="vn-time num">{failed ? "Can't play" : voiceClock(playing || pos ? pos : seconds)}</span>
    </span>
  );
}

/** Brief: the business in four numbers, with a way through to the full Business screen. */
export function BusinessGlance({ tiles, sample, onOpen }: { tiles: GlanceTile[]; sample?: boolean; onOpen?: () => void }) {
  return (
    <section className="bg-glance">
      <div className="sect"><h2 className="h2">Business</h2>{onOpen ? <button className="link" onClick={onOpen}>Open Business ›</button> : null}</div>
      <div className="bg-tiles">
        {tiles.map((t, i) => (
          <div key={t.key} className="bg-tile" style={{ ["--i" as string]: i }}>
            <b className="num">{t.value}</b>
            <span>{t.label}</span>
            {t.note && <small>{t.note}</small>}
          </div>
        ))}
      </div>
      {sample && <div className="tiny" style={{ marginTop: 8 }}>Sample figures. Your own fill in when you sign in.</div>}
    </section>
  );
}
