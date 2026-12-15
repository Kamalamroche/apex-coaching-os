import { aiConnection, askAiUrl, type AiAsk } from "@apex/core";
import { AiMark, Icons, Label, Sheet } from "@apex/ui";
import { useEffect, useState } from "react";
import type { CoachLiveProps } from "../CoachApp";
import { useAiConnectApi } from "./AiDrafts";
import { copyText } from "./CoachLeads";

type App = "Claude" | "ChatGPT";

/** The assistants this coach has connected (an address made for them), Claude first. Empty until one is set up. */
export function useAiApps(live?: CoachLiveProps): App[] {
  const api = useAiConnectApi(live);
  const [apps, setApps] = useState<App[]>([]);
  useEffect(() => {
    let alive = true;
    api.keys().then((k) => {
      if (!alive) return;
      const c = aiConnection(k);
      setApps((["Claude", "ChatGPT"] as const).filter((a) => c.apps.includes(a)));
    }, () => { /* hidden when it can't be read */ });
    return () => { alive = false; };
  }, [api]);
  return apps;
}

/**
 * "Ask Claude": one tap opens a list of ready questions; picking one opens a new chat in the coach's
 * assistant with the question typed in (and copies it, in case the app doesn't fill it). Hidden until
 * ChatGPT or Claude is connected in Business › ChatGPT and Claude.
 */
export function AskAi({ live, asks, about, say, compact }: { live?: CoachLiveProps; asks: (detail: string) => AiAsk[]; about: string; say: (m: string) => void; compact?: boolean }) {
  const apps = useAiApps(live);
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<App | null>(null);
  const [detail, setDetail] = useState("");
  const [needing, setNeeding] = useState<string | null>(null);
  const use = app ?? apps[0] ?? null;
  if (!use) return null;
  const list = asks(detail);
  const go = (a: AiAsk) => {
    if (a.needs && !detail.trim()) { setNeeding(a.id); return; }
    void copyText(a.text);
    window.open(askAiUrl(use, a.text), "_blank", "noopener");
    say(`Opening ${use} with your question. It's copied too, in case it needs pasting`);
    setOpen(false); setNeeding(null); setDetail("");
  };
  return (
    <>
      <button type="button" className={`btn ${compact ? "ghost sm" : ""} ask-ai`} onClick={() => setOpen(true)}>
        <AiMark app={use} nameless size="sm" /> Ask {use}
      </button>
      {open && (
        <Sheet label={`Ask ${use}`} onClose={() => { setOpen(false); setNeeding(null); }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="sect" style={{ margin: 0 }}>
              <h2 className="h2">Ask {use}</h2>
              <button className="iconbtn" onClick={() => { setOpen(false); setNeeding(null); }}>Close</button>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {apps.length > 1
                ? apps.map((a) => <button key={a} type="button" className={`chip ${use === a ? "on" : ""}`} aria-pressed={use === a} onClick={() => setApp(a)}>{a}</button>)
                : <AiMark app={use} />}
              <span className="tiny">About {about}. Reads your APEX data; anything it writes waits for you in Builder.</span>
            </div>
            <div className="ai-cmds">
              {list.map((a) => (
                <div key={a.id} className={`ai-cmd ${needing === a.id ? "open" : ""}`}>
                  <button type="button" onClick={() => go(a)}>
                    <span className="mi c2"><Icons.spark /></span>
                    <span className="grow"><span className="h3" style={{ display: "block" }}>{a.title}</span>{a.needs && <span className="tiny">You say what, {use} drafts it</span>}</span>
                    <Icons.forward width={16} height={16} style={{ color: "var(--text3)" }} />
                  </button>
                  {needing === a.id && a.needs && (
                    <div className="ai-cmd-body">
                      <label className="stack" style={{ gap: 4 }}>
                        <span className="tiny">{a.needs.title}</span>
                        <input className="field" autoFocus value={detail} placeholder={`e.g. ${a.needs.example}`} onChange={(e) => setDetail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && detail.trim()) go(a); }} />
                      </label>
                      <button className="btn act block" disabled={!detail.trim()} onClick={() => go(a)}>Open in {use} <Icons.forward width={15} height={15} /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}><Label kind="ai">AI suggestion</Label><span className="tiny">Check anything important in APEX before you act on it.</span></div>
          </div>
        </Sheet>
      )}
    </>
  );
}
