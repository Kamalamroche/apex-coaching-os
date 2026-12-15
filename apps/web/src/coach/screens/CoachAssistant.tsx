import { AI_COMMANDS, AI_EXAMPLE_QUESTIONS, AI_SETTINGS_LINKS, AI_SETUP, AI_TOOLS, AI_WRITE_TOOLS, aiConnection, aiKeyApp, aiKeyHint, aiKeyStatus, fillAiCommand, maskConnectorUrl, type AiCommand, type AiConnection, type AiKey } from "@apex/core";
import { AiMark, BackLink, Icons, Label, Sheet } from "@apex/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAppInfo } from "../../app/AppContext";
import { AI_CONNECT_NEEDS_UPDATE, demoAiConnect, liveAiConnect } from "../../data/aiConnect";
import type { CoachLiveProps } from "../CoachApp";
import { copyText } from "./CoachLeads";

/** Coach: connect ChatGPT or Claude to read (never change) their own clients' data, through a personal connector address. */
export function CoachAssistant({ live, onBack, say }: { live?: CoachLiveProps; onBack: () => void; say: (m: string) => void }) {
  const { mode } = useAppInfo();
  const api = useMemo(() => (mode === "live" && live ? liveAiConnect(live.db, live.coachId) : demoAiConnect()), [mode, live]);
  const [keys, setKeys] = useState<AiKey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [label, setLabel] = useState("Claude");
  const [made, setMade] = useState<{ url: string; label: string; hint: string } | null>(null);
  const [app, setApp] = useState<"Claude" | "ChatGPT">("Claude");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try { setKeys(await api.keys()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [api]);
  useEffect(() => { void reload(); }, [reload]);

  const make = async () => {
    setBusy(true);
    try {
      const r = await api.make(label);
      setMade({ url: r.url, label: label.trim(), hint: aiKeyHint(r.key) });
      setApp(aiKeyApp(label) ?? "Claude");
      await reload();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      say(msg === AI_CONNECT_NEEDS_UPDATE ? "This needs one SQL step in Supabase first" : msg);
    }
    setBusy(false);
  };
  const revoke = async (k: AiKey) => {
    if (!confirm(`Switch off "${k.label}"? ${k.label} stops reading your clients straight away. You can make a new address any time.`)) return;
    try { await api.revoke(k.id); await reload(); say(`${k.label} switched off`); }
    catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  const rename = async (k: AiKey, to: "Claude" | "ChatGPT") => {
    try { await api.rename(k.id, to); await reload(); say(`Marked as ${to}`); }
    catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  const close = () => { setMaking(false); setMade(null); };
  // While the new address waits for its first question, look every few seconds so the coach sees it work.
  const madeKey = made ? keys?.find((k) => k.hint === made.hint && !k.revokedAt) ?? null : null;
  const firstUse = !!madeKey?.lastUsedAt;
  useEffect(() => {
    if (!made || firstUse) return;
    const t = window.setInterval(() => void reload(), 4000);
    return () => window.clearInterval(t);
  }, [made, firstUse, reload]);
  const clientNames = useMemo(() => (live?.clients ?? []).map((c) => c.name), [live]);
  const steps = AI_SETUP.find((s) => s.app === app)!;
  const active = keys?.filter((k) => !k.revokedAt) ?? [];
  const off = keys?.filter((k) => k.revokedAt) ?? [];
  const status = keys ? aiConnection(keys) : null;

  return (
    <>
      <BackLink onClick={onBack}>Business</BackLink>
      <div><div className="eyebrow">Business</div><h1 className="h1">ChatGPT and Claude</h1></div>
      {status && <AiStatusCard status={status} />}
      <p className="small" style={{ margin: 0 }}>Ask your own AI assistant about your clients, in plain words. It can <b>read</b> your clients' workouts, food logs, check-ins and programmes, and <b>write programme drafts</b> for you: strength, cardio, mobility or mixed. A draft waits in Builder until you check and accept it, so you stay in charge of the training. It only ever sees your clients.</p>

      <div className="sect" style={{ marginBottom: 0 }}><h2 className="h3">Ready-made commands</h2><Label kind="ai">AI suggestion</Label></div>
      <AiCommands clients={clientNames} say={say} />
      <div className="tiny">In Claude, find them under <b>+ › APEX</b>. In ChatGPT, copy one and paste it into a chat. Anything they write for a client waits in Builder for you.</div>

      <section className="card stack" style={{ gap: 10 }}>
        <div className="sect" style={{ margin: 0 }}><h2 className="h3">Or just ask</h2></div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {AI_EXAMPLE_QUESTIONS.map((q) => <span key={q} className="chip" style={{ whiteSpace: "normal", maxWidth: "100%", borderRadius: 14, lineHeight: 1.35 }}>{q}</span>)}
        </div>
        <div className="tiny">Answers come from ChatGPT or Claude, worded by them from your APEX data. Check anything important in APEX before acting on it.</div>
      </section>

      <div className="sect" style={{ marginBottom: 0 }}><h2 className="h3">What it can read</h2><Label kind="data">Data</Label></div>
      <div className="card flat list">
        {AI_TOOLS.map((t, i) => (
          <div key={t.name} className="li">
            <span className={`mi c${(i % 4) + 1}`}>{[<Icons.clients key="a" />, <Icons.clock key="b" />, <Icons.train key="c" />, <Icons.food key="d" />, <Icons.note key="e" />, <Icons.calendar key="g" />, <Icons.progress key="h" />, <Icons.build key="f" />][i] ?? <Icons.eye />}</span>
            <div className="grow"><div className="h3">{t.title}</div><div className="tiny">{t.note}</div></div>
            <Icons.eye width={16} height={16} style={{ color: "var(--text3)" }} aria-label="Read only" />
          </div>
        ))}
      </div>

      <div className="sect" style={{ marginBottom: 0 }}><h2 className="h3">What it can write</h2><Label kind="dec">Coach decision</Label></div>
      <div className="card flat list">
        {AI_WRITE_TOOLS.map((t) => (
          <div key={t.name} className="li">
            <span className="mi c3"><Icons.edit /></span>
            <div className="grow"><div className="h3">{t.title}</div><div className="tiny">{t.note}</div></div>
            <Icons.lock width={16} height={16} style={{ color: "var(--text3)" }} aria-label="Waits for you" />
          </div>
        ))}
      </div>

      <div className="sect" style={{ marginBottom: 0 }}><h2 className="h3">Your connections</h2><span className="tiny">{active.length} on</span></div>
      {error && <div className="card small">{error === AI_CONNECT_NEEDS_UPDATE ? "This needs one SQL step in Supabase first. Ask Claude for the step." : error}</div>}
      {!keys && !error && <div className="card small">Loading…</div>}
      {keys && (
        <div className="card flat list">
          {keys.length === 0 && <div className="li small">None yet. Make an address below, then paste it into ChatGPT or Claude.</div>}
          {[...active, ...off].map((k) => (
            <div key={k.id} className="li" style={k.revokedAt ? { opacity: 0.6 } : undefined}>
              {aiKeyApp(k.label) ? <AiMark app={aiKeyApp(k.label)!} nameless size="lg" /> : <span className={`mi ${k.revokedAt ? "" : "c2"}`}><Icons.link /></span>}
              <div className="grow">
                <div className="h3">{k.label} <span className="tiny num">…{k.hint}</span></div>
                <div className="tiny">{aiKeyStatus(k)}</div>
                {!k.revokedAt && !aiKeyApp(k.label) && (
                  <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span className="tiny">Which assistant is this?</span>
                    {(["Claude", "ChatGPT"] as const).map((a) => <button key={a} type="button" className="chip" onClick={() => void rename(k, a)}>{a}</button>)}
                  </div>
                )}
              </div>
              {!k.revokedAt && <button className="btn ghost" onClick={() => void revoke(k)}>Switch off</button>}
            </div>
          ))}
        </div>
      )}
      <button className="btn act block" onClick={() => setMaking(true)}><Icons.plus width={16} height={16} /> Connect ChatGPT or Claude</button>
      <div className="tiny">Each address works like a password. Don't share it. If one gets out, switch it off here and make another.</div>

      {making && (
        <Sheet label="Connect an AI assistant" onClose={close}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="sect" style={{ margin: 0 }}><h2 className="h2">{made ? `Your ${made.label} address` : "Connect an AI assistant"}</h2><button className="iconbtn" onClick={close}>Close</button></div>
            {!made && (
              <>
                <div className="ai-pick" role="radiogroup" aria-label="Which assistant">
                  {(["Claude", "ChatGPT"] as const).map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={aiKeyApp(label) === a} onClick={() => setLabel(a)}>
                      <AiMark app={a} size="lg" />
                      <span>{a === "Claude" ? "Any Claude plan" : "Paid ChatGPT plans"}</span>
                    </button>
                  ))}
                </div>
                <input className="field" aria-label="Name" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name, e.g. Claude on my laptop" />
                <button className="btn act block" disabled={busy} onClick={() => void make()}><Icons.lock width={15} height={15} /> {busy ? "Making…" : "Make my private address"}</button>
              </>
            )}
            {made && (
              <>
                <div className="card flat small" style={{ padding: 12, wordBreak: "break-all", fontFamily: "var(--mono, ui-monospace, monospace)" }}>{made.url}</div>
                <button className="btn act block" onClick={() => void copyText(made.url).then((ok) => ok && say("Address copied"))}><Icons.copy width={15} height={15} /> Copy address</button>
                <div className="tiny">Shown once. APEX keeps only a scrambled copy, so copy it now. Later you'll see it as {maskConnectorUrl(made.url).split("/").pop()}.</div>
                <a className="btn block" href={AI_SETTINGS_LINKS[app]} target="_blank" rel="noreferrer"><Icons.link width={15} height={15} /> Open {app} settings</a>
                <ol className="small stack" style={{ gap: 6, margin: 0, paddingLeft: 20 }}>
                  {steps.steps.map((s) => <li key={s}>{s}</li>)}
                </ol>
                <div className="tiny">{app === "ChatGPT" ? "Developer mode needs a paid ChatGPT plan." : "Free Claude plans allow one custom connector."} Setting up {app === "Claude" ? "ChatGPT" : "Claude"} instead? <button type="button" className="link" onClick={() => setApp(app === "Claude" ? "ChatGPT" : "Claude")}>Show its steps</button></div>
                <div className={`ai-wait ${firstUse ? "done" : ""}`} role="status">
                  <span className="ai-status-dot" aria-hidden="true" />
                  <span>{firstUse ? `It works. ${made.label} just asked APEX its first question.` : `Waiting for ${made.label}'s first question… Ask it "Who needs me today?" once it's added.`}</span>
                </div>
                {firstUse && <button className="btn act block" onClick={close}>Done</button>}
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Big, plain sign at the top: is an assistant connected, which one, and when it last asked. */
export function AiStatusCard({ status }: { status: AiConnection }) {
  return (
    <div className={`ai-status full ${status.state}`} role="status">
      <span className="ai-status-dot" aria-hidden="true" />
      <div className="grow">
        <div className="h3">{status.state === "connected" ? `Connected to ${status.title}` : status.state === "ready" ? "Almost connected" : "Not connected"}</div>
        <div className="tiny">{status.state === "connected" ? status.line.replace(/^Connected to [^·]+· /, "Last ") : status.state === "ready" ? status.line : "Connect ChatGPT or Claude below to ask about your clients in plain words."}</div>
      </div>
      {status.state !== "none" && <div className="ai-apps">{status.apps.map((a) => <AiMark key={a} app={a} size="sm" />)}</div>}
    </div>
  );
}

/** The ready-made asks: tap one, fill in who and what, copy. Claude also lists them under + › APEX. */
function AiCommands({ clients, say }: { clients: string[]; say: (m: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const icon = (c: AiCommand) => ({ morning_check: <Icons.brief />, weekly_review: <Icons.calendar />, new_programme: <Icons.build />, change_programme: <Icons.edit />, next_block: <Icons.up />, check_in_replies: <Icons.chat />, nutrition_check: <Icons.food /> } as Record<string, ReactNode>)[c.id] ?? <Icons.spark />;
  const first = useRef<HTMLInputElement | null>(null);
  useEffect(() => { first.current?.focus(); }, [open]);
  return (
    <div className="ai-cmds">
      {AI_COMMANDS.map((c, i) => {
        const on = open === c.id;
        const v = values[c.id] ?? {};
        const missing = c.args.filter((a) => a.required && !(v[a.name] ?? "").trim());
        const text = fillAiCommand(c, v);
        return (
          <div key={c.id} className={`ai-cmd ${on ? "open" : ""}`}>
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : c.id)}>
              <span className={`mi c${(i % 4) + 1}`}>{icon(c)}</span>
              <span className="grow"><span className="h3" style={{ display: "block" }}>{c.title}</span><span className="tiny">{c.when}</span></span>
              <Icons.forward width={16} height={16} style={{ color: "var(--text3)", transform: on ? "rotate(-90deg)" : "rotate(90deg)", transition: "transform .2s" }} />
            </button>
            {on && (
              <div className="ai-cmd-body">
                {c.args.map((a, n) => (
                  <label key={a.name} className="stack" style={{ gap: 4 }}>
                    <span className="tiny">{a.title}{a.required ? "" : " (optional)"}</span>
                    <input
                      ref={n === 0 ? first : undefined}
                      className="field"
                      list={a.name === "client" ? "ai-client-names" : undefined}
                      value={v[a.name] ?? ""}
                      placeholder={a.name === "client" ? (a.required ? "Client's name" : "Everyone") : `e.g. ${a.example}`}
                      onChange={(e) => setValues((all) => ({ ...all, [c.id]: { ...v, [a.name]: e.target.value } }))}
                    />
                  </label>
                ))}
                <div className="ai-cmd-text">{text}</div>
                <button
                  className="btn act block"
                  disabled={missing.length > 0}
                  onClick={() => void copyText(text).then((ok) => ok && say(`Copied. Paste it into ChatGPT or Claude`))}
                >
                  <Icons.copy width={15} height={15} /> {missing.length ? `Add ${missing.map((m) => m.title.toLowerCase()).join(" and ")}` : "Copy command"}
                </button>
              </div>
            )}
          </div>
        );
      })}
      <datalist id="ai-client-names">{clients.map((n) => <option key={n} value={n} />)}</datalist>
    </div>
  );
}
