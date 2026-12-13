import { aiDraftSummary, type AiDraft } from "@apex/core";
import { Icons, Label } from "@apex/ui";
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

/** Programmes ChatGPT or Claude wrote through the APEX connector, waiting for the coach. Hidden when there are none. */
export function AiDraftsCard({ live, onOpen, refresh = 0, say }: { live?: CoachLiveProps; onOpen: (d: AiDraft) => void; refresh?: number; say: (m: string) => void }) {
  const api = useAiConnectApi(live);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const load = useCallback(() => { api.drafts().then(setDrafts, () => setDrafts([])); }, [api]);
  useEffect(load, [load, refresh]);
  if (!drafts.length) return null;
  const nameOf = (id: string | null) => (id ? live?.clients?.find((c) => c.id === id)?.name : null);
  const remove = async (d: AiDraft) => {
    if (!confirm(`Delete the draft "${d.name}"?`)) return;
    try { await api.removeDraft(d.id); load(); say("Draft deleted"); } catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <section className="card stack full ai-drafts" style={{ gap: 10 }}>
      <div className="sect" style={{ margin: 0 }}>
        <h2 className="h3"><Icons.spark width={16} height={16} style={{ verticalAlign: -2, marginRight: 6 }} />Drafts from ChatGPT and Claude</h2>
        <Label kind="ai">AI suggestion</Label>
      </div>
      <div className="tiny">Nothing reaches a client until you open a draft, check every line and accept it.</div>
      <div className="card flat list">
        {drafts.map((d) => {
          const who = nameOf(d.clientId);
          return (
            <div key={d.id} className="li" style={{ flexWrap: "wrap", rowGap: 10 }}>
              <span className="mi c3"><Icons.train /></span>
              <div className="grow" style={{ minWidth: 180, flexBasis: 0 }}>
                <div className="h3">{d.name}</div>
                <div className="tiny">{aiDraftSummary(d.body)}{who ? ` · for ${who}` : ""} · {d.source}, {ago(d.createdAt)}</div>
                {d.note && <div className="tiny" style={{ marginTop: 2 }}>“{d.note}”</div>}
              </div>
              <div className="row" style={{ gap: 8, marginLeft: "auto" }}>
                <button className="iconbtn" aria-label={`Delete ${d.name}`} onClick={() => void remove(d)}><Icons.trash width={15} height={15} /></button>
                <button className="btn act sm" onClick={() => onOpen(d)}>Check and use</button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
