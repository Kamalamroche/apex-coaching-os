import { aiDraftSummary, exerciseById, sampleAiChange, type AiDraft, type Program } from "@apex/core";
import { AiMark, Icons, Label } from "@apex/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { demoAiConnect, liveAiConnect, type AiConnectApi } from "../../data/aiConnect";
import type { CoachLiveProps } from "../CoachApp";

export function useAiConnectApi(live?: CoachLiveProps): AiConnectApi {
  const { mode } = useAppInfo();
  return useMemo(() => (mode === "live" && live ? liveAiConnect(live.db, live.coachId) : demoAiConnect()), [mode, live]);
}

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

/** The assistant's summary when a draft changes the client's current programme (propose_programme_change), else null. */
export const aiChange = (d: Pick<AiDraft, "note">): string | null => (d.note?.startsWith("Changes: ") ? d.note.slice(9) : null);

/** Programmes ChatGPT or Claude wrote through the APEX connector, waiting for the coach. Hidden when there are none. */
export function AiDraftsCard({ live, onOpen, refresh = 0, say, program }: { live?: CoachLiveProps; onOpen: (d: AiDraft) => void; refresh?: number; say: (m: string) => void; program?: Program }) {
  const api = useAiConnectApi(live);
  const { mode } = useAppInfo();
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  // The demo also shows a change Claude proposed to this client's programme, built from the programme on screen.
  const demoChange = useMemo(() => {
    if (mode !== "demo" || !program?.days.some((d) => d.items.length)) return null;
    const c = sampleAiChange(program, (id) => exerciseById(id)?.name ?? `Exercise ${id}`);
    return c ? { id: "sample-ai-change", name: program.name, body: c.body, note: c.note, source: "Claude", clientId: null, createdAt: new Date(Date.now() - 6 * 60000).toISOString(), usedAt: null } satisfies AiDraft : null;
  }, [mode, program]);
  const load = useCallback(() => {
    api.drafts().then((ds) => {
      const gone = (() => { try { return localStorage.getItem("apex-ai-demo-change-done") === "1"; } catch { return false; } })();
      setDrafts(demoChange && !gone ? [demoChange, ...ds] : ds);
    }, () => setDrafts([]));
  }, [api, demoChange]);
  useEffect(load, [load, refresh]);
  if (!drafts.length) return null;
  const nameOf = (id: string | null) => (id ? live?.clients?.find((c) => c.id === id)?.name : null);
  const remove = async (d: AiDraft) => {
    if (!confirm(`Delete the draft "${d.name}"?`)) return;
    if (d.id === "sample-ai-change") { try { localStorage.setItem("apex-ai-demo-change-done", "1"); } catch { /* this visit only */ } load(); return; }
    try { await api.removeDraft(d.id); load(); say("Draft deleted"); } catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <section className="card stack full ai-drafts" style={{ gap: 10 }}>
      <div className="sect" style={{ margin: 0 }}>
        <h2 className="h3"><Icons.spark width={16} height={16} style={{ verticalAlign: -2, marginRight: 6 }} />From ChatGPT and Claude</h2>
        <Label kind="ai">AI suggestion</Label>
      </div>
      <div className="tiny">Nothing reaches a client until you open a draft, check every line and accept it.</div>
      <div className="card flat list">
        {drafts.map((d) => {
          const who = nameOf(d.clientId);
          const change = aiChange(d);
          const elsewhere = !!(d.clientId && live?.activeClientId && d.clientId !== live.activeClientId && who);
          return (
            <div key={d.id} className="li" style={{ flexWrap: "wrap", rowGap: 10 }}>
              <span className={`mi ${change ? "c2" : "c3"}`}>{change ? <Icons.edit /> : <Icons.train />}</span>
              <div className="grow" style={{ minWidth: 180, flexBasis: 0 }}>
                <div className="h3">{change ? `Changes to ${d.name}` : d.name}</div>
                <div className="tiny row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <AiMark app={d.source} size="sm" />
                  <span>{change ? "Changes" : aiDraftSummary(d.body)}{who ? ` · for ${who}` : ""} · {ago(d.createdAt)}</span>
                </div>
                {(change ?? d.note) && <div className="tiny" style={{ marginTop: 4 }}>“{change ?? d.note}”</div>}
              </div>
              <div className="row" style={{ gap: 8, marginLeft: "auto" }}>
                <button className="iconbtn" aria-label={`Delete ${d.name}`} onClick={() => void remove(d)}><Icons.trash width={15} height={15} /></button>
                {elsewhere
                  ? <button className="btn sm" onClick={() => live?.setActiveClientId(d.clientId!)}>Open {who!.split(" ")[0]}</button>
                  : <button className="btn act sm" onClick={() => onOpen(d)}>{change ? "See changes" : "Check and use"}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
