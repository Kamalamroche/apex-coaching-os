import type { ReactNode } from "react";
import { Icons } from "./icons";

export type AiApp = "Claude" | "ChatGPT";

/**
 * The assistants' own logos, once their owners approve APEX using them (Anthropic and OpenAI both ask
 * for approval first). Until then each assistant shows by name with a neutral APEX glyph.
 */
const LOGOS: Partial<Record<AiApp, ReactNode>> = {};

/** "Claude" or "ChatGPT" as a small badge: the logo when approved, else a neutral glyph and the name. */
export function AiMark({ app, size = "md", nameless }: { app: AiApp | string; size?: "sm" | "md" | "lg"; nameless?: boolean }) {
  const known = app === "Claude" || app === "ChatGPT" ? (app as AiApp) : null;
  const logo = known ? LOGOS[known] : undefined;
  return (
    <span className={`ai-mark ${size} ${known ? known.toLowerCase() : "other"}`} title={app}>
      <span className="ai-mark-glyph" aria-hidden="true">{logo ?? <Icons.spark />}</span>
      {!nameless && <span className="ai-mark-name">{app}</span>}
    </span>
  );
}
