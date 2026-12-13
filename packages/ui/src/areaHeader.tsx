import type { ReactNode } from "react";
import { Icons, type IconName } from "./icons";

/* Trainer-app page header (13 Dec 2026): the area's icon on a solid chip of its colour, the kicker and title, and an
   optional strip of up to three numbers, so each page says at a glance where you are and what matters. The colour
   comes from the shell's --area (coachLook.css), so the same header turns blue on Clients and green on Nutrition. */
export function AreaHeader({ icon, eyebrow, title, stats, small = false }: {
  icon: IconName;
  eyebrow: string;
  title: string;
  stats?: { value: ReactNode; label: string; tone?: string }[];
  small?: boolean;
}) {
  const I = Icons[icon];
  return (
    <header className={`ah${small ? " small" : ""}`}>
      <span className="ah-ic" aria-hidden="true"><I /></span>
      <div className="ah-txt"><div className="eyebrow">{eyebrow}</div><h1 className="h1">{title}</h1></div>
      {stats && stats.length > 0 && (
        <div className="ah-stats">
          {stats.map((s, i) => <div key={s.label} style={{ ["--i" as string]: i }}><b className="num" style={s.tone ? { color: s.tone } : undefined}>{s.value}</b><small>{s.label}</small></div>)}
        </div>
      )}
    </header>
  );
}
