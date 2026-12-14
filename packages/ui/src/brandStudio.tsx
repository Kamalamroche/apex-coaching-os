import { BRAND_ACCENTS, accentStyle, type BrandAccent } from "@apex/core";
import type { CSSProperties } from "react";
import { Icons } from "./icons";
import { BrandMark } from "./Shell";
import "./brandStudio.css";

/** A small phone showing how the client app looks with the trainer's brand: top bar, today's card, a button and a chip. */
export function BrandPreview({ name, logo, accent, on, clientName = "Priya" }: { name: string; logo: string | null; accent: BrandAccent; on: boolean; clientName?: string }) {
  const shown = on && (!!name.trim() || !!logo);
  return (
    <div className="bs-phone" style={shown ? (accentStyle(accent) as CSSProperties) : undefined} aria-label="Preview of your client app">
      <div className="bs-top">
        {shown ? <BrandMark brand={{ name: name.trim(), logo }} height={24} /> : <b className="bs-apex">APEX</b>}
      </div>
      <div className="bs-body">
        <span className="bs-hi">Good morning, {clientName}</span>
        <div className="bs-card">
          <span className="bs-eyebrow">Today</span>
          <b>Lower A · Strength</b>
          <span className="bs-meta">6 exercises · 50 min</span>
          <span className="bs-btn"><Icons.play width={12} height={12} /> Start workout</span>
        </div>
        <div className="bs-row">
          <span className="bs-chip on">This week</span>
          <span className="bs-chip">Habits</span>
          <span className="bs-chip">Water</span>
        </div>
        <div className="bs-ring"><i style={{ ["--p" as string]: "68%" }} /><span>3 of 4 sessions</span></div>
      </div>
      <div className="bs-tabs">{(["today", "train", "progress", "chat", "more"] as const).map((t, i) => { const I = Icons[t]; return <span key={t} className={i === 0 ? "on" : ""}><I width={14} height={14} /></span>; })}</div>
      {!shown && <div className="bs-off">Clients see plain APEX until you switch your brand on.</div>}
    </div>
  );
}

/** Round colour buttons for the accent: only APEX token colours, so every one stays readable. */
export function AccentPicker({ value, onChange }: { value: BrandAccent; onChange: (a: BrandAccent) => void }) {
  return (
    <div className="bs-swatches" role="radiogroup" aria-label="Colour">
      {BRAND_ACCENTS.map((a) => (
        <button key={a.key} type="button" role="radio" aria-checked={value === a.key} className={`bs-swatch${value === a.key ? " on" : ""}`} onClick={() => onChange(a.key)} title={a.label}>
          <i style={{ background: a.token }} />
          <span>{a.label}</span>
        </button>
      ))}
    </div>
  );
}
