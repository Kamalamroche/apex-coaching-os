import { accentStyle, brandInitials, type ShownBrand } from "@apex/core";
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useReveal } from "./reveal";
import { ApexLogo, Icons, type IconName } from "./icons";
import { ThemeButton } from "./ThemeButton";
import { useT } from "./prefs";

export interface TabDef<T extends string> {
  id: T;
  icon: IconName;
  label: string;
  dot?: boolean;
}

interface ShellProps<T extends string> {
  side: "Coach" | "Client";
  switchHref: string;
  tabs: TabDef<T>[];
  tab: T;
  setTab: (t: T) => void;
  wide?: boolean;
  /** Extra buttons in the top bar, e.g. Sign out. */
  actions?: ReactNode;
  /** A round button beside the tab bar, in the thumb's reach (the client's quick "+"). */
  quick?: ReactNode;
  /** The trainer's own brand (client app): their logo or name in the top bar and their colour on buttons. */
  brand?: ShownBrand | null;
  children: ReactNode;
}

/** The trainer's logo and business name, in place of the APEX logo. */
export function BrandMark({ brand, height = 28 }: { brand: Pick<ShownBrand, "name" | "logo">; height?: number }) {
  return (
    <span className="brandmark" style={{ ["--bm-h" as string]: `${height}px` }}>
      {brand.logo ? <img src={brand.logo} alt={brand.name || "Logo"} /> : <i aria-hidden="true">{brandInitials(brand.name)}</i>}
      {brand.name && <b>{brand.name}</b>}
    </span>
  );
}

/** App frame: top bar with logo and theme, content, floating tab bar (the open tab shows its name, the rest are icons). */
export function Shell<T extends string>({ side, switchHref, tabs, tab, setTab, wide, actions, brand, quick, children }: ShellProps<T>) {
  const nav = useRef<HTMLElement>(null);
  const tr = useT();
  const pill = useRef<HTMLSpanElement>(null);
  const main = useRef<HTMLElement>(null);
  useReveal(main);
  // The dark pill behind the open tab slides to the tab you pick and stretches to its width.
  useLayoutEffect(() => {
    const n = nav.current;
    const p = pill.current;
    if (!n || !p) return;
    const place = () => {
      const on = n.querySelector<HTMLElement>(".tab.on");
      if (!on) return;
      p.style.translate = `${on.offsetLeft}px 0`;
      p.style.width = `${on.offsetWidth}px`;
    };
    place();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    n.querySelectorAll(".tab").forEach((t) => ro?.observe(t));
    // Let the first placement land without sliding in from the left.
    requestAnimationFrame(() => p.classList.add("ready"));
    return () => ro?.disconnect();
  }, [tab, tabs.length]);
  return (
    <div className={`shell ${side.toLowerCase()} ${wide ? "wide" : ""}${brand ? " branded" : ""}${quick ? " has-quick" : ""}`} data-area={tab} style={brand ? (accentStyle(brand.accent) as CSSProperties) : undefined}>
      <div className="top">
        <a className="iconbtn" href={switchHref} aria-label="Switch app" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>{tr("← Switch")}</a>
        <div className="wordmark" style={{ gap: 7 }}>
          {brand ? <BrandMark brand={brand} /> : <ApexLogo height={28} />}
        </div>
        <div style={{ display: "flex", gap: 6 }}>{actions}<ThemeButton /></div>
      </div>
      <main ref={main} className="main">{children}</main>
      <nav ref={nav} className="tabs" aria-label={`${side} navigation`}>
        <span ref={pill} className="tab-pill" aria-hidden="true" />
        {tabs.map((t) => {
          const Icon = Icons[t.icon];
          return (
            <button key={t.id} data-tab={t.id} className={`tab ${tab === t.id ? "on" : ""}`} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }} aria-current={tab === t.id ? "page" : undefined} aria-label={tr(t.label)} title={tr(t.label)}>
              <i className="ic"><Icon /></i>
              <span>{tr(t.label)}</span>
              {t.dot && <i className="dot" />}
            </button>
          );
        })}
      </nav>
      {quick && <div className="tab-quick">{quick}</div>}
    </div>
  );
}
