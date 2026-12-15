import { SAMPLE_AI_DRAFT_BODY, aiKeyHint, aiKeyLabelProblem, connectorUrl, hashAiKey, makeAiKey, type AiDraft, type AiKey } from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./supabase";

/** The coach's keys for ChatGPT / Claude. The key itself is only ever returned once, by make(). */
export interface AiConnectApi {
  keys(): Promise<AiKey[]>;
  make(label: string): Promise<{ key: string; url: string }>;
  revoke(id: string): Promise<void>;
  /** Rename a connection, e.g. to say it's Claude or ChatGPT. */
  rename(id: string, label: string): Promise<void>;
  /** Programme drafts written by the assistant, newest first, not yet used. */
  drafts(): Promise<AiDraft[]>;
  markUsed(id: string): Promise<void>;
  removeDraft(id: string): Promise<void>;
}

export const AI_CONNECT_NEEDS_UPDATE = "needs-update";
const isMissing = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const err = (e: { code?: string; message: string }) => (isMissing(e) ? new Error(AI_CONNECT_NEEDS_UPDATE) : new Error(e.message));

type Row = { id: string; label: string; hint: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
type DraftRow = { id: string; name: string; body: string; note: string | null; source: string; client_id: string | null; created_at: string; used_at: string | null };
const fromDraft = (r: DraftRow): AiDraft => ({ id: r.id, name: r.name, body: r.body, note: r.note, source: r.source, clientId: r.client_id, createdAt: r.created_at, usedAt: r.used_at });
const fromRow = (r: Row): AiKey => ({ id: r.id, label: r.label, hint: r.hint, createdAt: r.created_at, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at });

export function liveAiConnect(db: SupabaseClient, coachId: string): AiConnectApi {
  return {
    async keys() {
      const { data, error } = await db.from("coach_api_keys").select("id, label, hint, created_at, last_used_at, revoked_at").eq("coach_id", coachId).order("created_at", { ascending: false }).returns<Row[]>();
      if (error) throw err(error);
      return (data ?? []).map(fromRow);
    },
    async make(label) {
      const problem = aiKeyLabelProblem(label);
      if (problem) throw new Error(problem);
      const key = makeAiKey();
      const { error } = await db.from("coach_api_keys").insert({ coach_id: coachId, key_hash: await hashAiKey(key), hint: aiKeyHint(key), label: label.trim() });
      if (error) throw err(error);
      return { key, url: connectorUrl(supabaseUrl, key) };
    },
    async revoke(id) {
      const { error } = await db.from("coach_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("coach_id", coachId);
      if (error) throw err(error);
    },
    async rename(id, label) {
      const problem = aiKeyLabelProblem(label);
      if (problem) throw new Error(problem);
      const { error } = await db.from("coach_api_keys").update({ label: label.trim() }).eq("id", id).eq("coach_id", coachId);
      if (error) throw err(error);
    },
    async drafts() {
      const { data, error } = await db.from("coach_ai_drafts").select("id, name, body, note, source, client_id, created_at, used_at").eq("coach_id", coachId).is("used_at", null).order("created_at", { ascending: false }).limit(20).returns<DraftRow[]>();
      if (error) throw err(error);
      return (data ?? []).map(fromDraft);
    },
    async markUsed(id) {
      const { error } = await db.from("coach_ai_drafts").update({ used_at: new Date().toISOString() }).eq("id", id).eq("coach_id", coachId);
      if (error) throw err(error);
    },
    async removeDraft(id) {
      const { error } = await db.from("coach_ai_drafts").delete().eq("id", id).eq("coach_id", coachId);
      if (error) throw err(error);
    },
  };
}

const KEY = "apex-ai-keys-v1";
const DRAFTS = "apex-ai-drafts-v1";

const SAMPLE_DRAFT: AiDraft = {
  id: "sample-ai-draft", name: "Hybrid block 1", body: SAMPLE_AI_DRAFT_BODY, source: "Claude", clientId: null,
  note: "Two strength days, one engine day and an easy run with mobility. Loads are starting points from her last block.",
  createdAt: new Date(Date.now() - 20 * 60000).toISOString(), usedAt: null,
};
const readDrafts = (): AiDraft[] => {
  try { const raw = localStorage.getItem(DRAFTS); return raw ? (JSON.parse(raw) as AiDraft[]) : [SAMPLE_DRAFT]; } catch { return [SAMPLE_DRAFT]; }
};
const writeDrafts = (v: AiDraft[]) => { try { localStorage.setItem(DRAFTS, JSON.stringify(v)); } catch { /* this visit only */ } };

/** Demo: keys are kept on this device and the address points at an example project. */
export function demoAiConnect(): AiConnectApi {
  const read = (): AiKey[] => {
    // A first visit shows a Claude connection already in use, so the demo shows what "connected" looks like.
    const sample: AiKey[] = [{ id: "sample-ai-key", label: "Claude", hint: "36IO", createdAt: new Date(Date.now() - 3 * 864e5).toISOString(), lastUsedAt: new Date(Date.now() - 12 * 60000).toISOString(), revokedAt: null }];
    try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as AiKey[]) : sample; } catch { return sample; }
  };
  const write = (v: AiKey[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* this visit only */ } };
  return {
    // The demo has no real assistant: a new address "gets" its first question a few seconds after it's made.
    async keys() { return read().map((k) => (!k.lastUsedAt && !k.revokedAt && Date.now() - Date.parse(k.createdAt) > 7000 ? { ...k, lastUsedAt: new Date(Date.parse(k.createdAt) + 7000).toISOString() } : k)); },
    async make(label) {
      const problem = aiKeyLabelProblem(label);
      if (problem) throw new Error(problem);
      const key = makeAiKey();
      write([{ id: crypto.randomUUID(), label: label.trim(), hint: aiKeyHint(key), createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null }, ...read()]);
      return { key, url: connectorUrl("https://your-project.supabase.co", key) };
    },
    async revoke(id) { write(read().map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k))); },
    async rename(id, label) { write(read().map((k) => (k.id === id ? { ...k, label: label.trim() } : k))); },
    async drafts() { return readDrafts().filter((d) => !d.usedAt); },
    async markUsed(id) { writeDrafts(readDrafts().map((d) => (d.id === id ? { ...d, usedAt: new Date().toISOString() } : d))); },
    async removeDraft(id) { writeDrafts(readDrafts().filter((d) => d.id !== id)); },
  };
}
