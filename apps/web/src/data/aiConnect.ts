import { aiKeyHint, aiKeyLabelProblem, connectorUrl, hashAiKey, makeAiKey, type AiKey } from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./supabase";

/** The coach's keys for ChatGPT / Claude. The key itself is only ever returned once, by make(). */
export interface AiConnectApi {
  keys(): Promise<AiKey[]>;
  make(label: string): Promise<{ key: string; url: string }>;
  revoke(id: string): Promise<void>;
}

export const AI_CONNECT_NEEDS_UPDATE = "needs-update";
const isMissing = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const err = (e: { code?: string; message: string }) => (isMissing(e) ? new Error(AI_CONNECT_NEEDS_UPDATE) : new Error(e.message));

type Row = { id: string; label: string; hint: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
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
  };
}

const KEY = "apex-ai-keys-v1";

/** Demo: keys are kept on this device and the address points at an example project. */
export function demoAiConnect(): AiConnectApi {
  const read = (): AiKey[] => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as AiKey[]; } catch { return []; }
  };
  const write = (v: AiKey[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* this visit only */ } };
  return {
    async keys() { return read(); },
    async make(label) {
      const problem = aiKeyLabelProblem(label);
      if (problem) throw new Error(problem);
      const key = makeAiKey();
      write([{ id: crypto.randomUUID(), label: label.trim(), hint: aiKeyHint(key), createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null }, ...read()]);
      return { key, url: connectorUrl("https://your-project.supabase.co", key) };
    },
    async revoke(id) { write(read().map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k))); },
  };
}
