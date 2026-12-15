import { EditorialTitle, Icons } from "@apex/ui";
import type { ReactNode } from "react";

/**
 * The banner at the top of a food page: a white-studio food photo with the page title in the app's cover lettering,
 * like the covers on Today and Train, but light, so the food pages feel like one set.
 */
export function NutBanner({ src, title, caption, children }: { src: string; title: string; caption?: string; children?: ReactNode }) {
  return (
    <header className="nb">
      <img className="nb-img" src={src} alt="" aria-hidden="true" />
      <div className="nb-text">
        <EditorialTitle as="h1" text={title} caption={caption} />
        {children}
      </div>
    </header>
  );
}

/** A small tile in a row of three, the same shape as the home page's bento tiles. */
export function NutTile({ icon, tone, value, unit, label, ring }: { icon: ReactNode; tone: string; value: string; unit?: string; label: string; /** 0-1: draws a ring round the icon. */ ring?: number | null }) {
  const pct = ring == null ? null : Math.max(0, Math.min(1, ring));
  return (
    <div className="nt" style={{ ["--tone" as string]: tone }}>
      <span className="nt-ic" aria-hidden="true">
        {pct != null && <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="var(--line)" strokeWidth="3" /><circle cx="20" cy="20" r="17" fill="none" stroke="var(--tone)" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(1, pct * 100)} 100`} transform="rotate(-90 20 20)" /></svg>}
        {icon}
      </span>
      <b className="num">{value}{unit && <small>{unit}</small>}</b>
      <span className="tiny">{label}</span>
    </div>
  );
}

/** Supermarket aisle → icon and colour, so a long list reads at a glance. */
export function aisleLook(group: string): { icon: ReactNode; tone: string } {
  const s = { width: 16, height: 16 };
  if (/protein/i.test(group)) return { icon: <Icons.protein {...s} />, tone: "var(--viz-1)" };
  if (/dairy/i.test(group)) return { icon: <Icons.water {...s} />, tone: "var(--data)" };
  if (/veg/i.test(group)) return { icon: <Icons.veg {...s} />, tone: "var(--good)" };
  if (/fruit/i.test(group)) return { icon: <Icons.veg {...s} />, tone: "var(--viz-4)" };
  if (/carb/i.test(group)) return { icon: <Icons.energy {...s} />, tone: "var(--act)" };
  if (/fat|nut/i.test(group)) return { icon: <Icons.spark {...s} />, tone: "var(--viz-3)" };
  if (/drink/i.test(group)) return { icon: <Icons.water {...s} />, tone: "var(--blue)" };
  if (/household/i.test(group)) return { icon: <Icons.washer {...s} />, tone: "var(--text3)" };
  if (/meal|snack/i.test(group)) return { icon: <Icons.food {...s} />, tone: "var(--viz-2)" };
  return { icon: <Icons.basket {...s} />, tone: "var(--text2)" };
}
