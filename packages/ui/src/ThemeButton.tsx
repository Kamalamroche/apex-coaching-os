import { useEffect, useState } from "react";
import { useT } from "./prefs";

type Mode = "system" | "dark" | "light";
/* Since 8 Dec 2026 the apps open in Light, the website's look. A new key, because every visit stored "system" under the
   old one; a Dark or Light someone picked on purpose carries over, and Auto (follow the phone) is still one tap away. */
const KEY = "apex-theme-v2";
const OLD_KEY = "apex-theme";
const NEXT: Record<Mode, Mode> = { light: "dark", dark: "system", system: "light" };

function readMode(): Mode {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "dark" || v === "light" || v === "system") return v;
    const old = localStorage.getItem(OLD_KEY);
    return old === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyMode(mode: Mode) {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
}

/** Sets the saved theme before the first paint, so an app never flashes the other theme while it loads. */
export function applySavedTheme() {
  if (typeof document !== "undefined") applyMode(readMode());
}

/** Lets colours fade across for a moment while the theme changes (motion.css). */
function crossFade() {
  const root = document.documentElement;
  root.classList.add("theming");
  window.setTimeout(() => root.classList.remove("theming"), 520);
}

/** Cycles Light → Dark → Auto. Auto follows the OS setting. */
export function ThemeButton() {
  const [mode, setMode] = useState<Mode>(readMode);
  useEffect(() => {
    applyMode(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* private mode: theme still applies for this visit */
    }
  }, [mode]);
  const next = NEXT[mode];
  const t = useT();
  return (
    <button className="iconbtn" onClick={() => { crossFade(); setMode(next); }} aria-label={`Theme: ${mode}. Switch to ${next}`}>
      {t(mode === "dark" ? "Dark" : mode === "light" ? "Light" : "Auto")}
    </button>
  );
}
