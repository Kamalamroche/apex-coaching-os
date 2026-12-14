import { brandProblem, emptyBrand, isAccent, logoPath, shownBrand, type Brand, type ShownBrand } from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";

/** The trainer's brand on the client app. Mirrors supabase/migrations/20261218090000_coach_brand.sql. */
export interface BrandApi {
  /** `gym` is the gym owner's brand when the trainer works in someone else's gym. */
  load(): Promise<{ brand: Brand; logo: string | null; gym: ShownBrand | null }>;
  save(b: Brand): Promise<void>;
  /** Stores a PNG logo in the trainer's folder and returns its path and link. Save the brand with it afterwards. */
  uploadLogo(png: Blob): Promise<{ path: string; url: string }>;
  /** Removes an old or unused logo file. */
  dropLogo(path: string): Promise<void>;
}

export const BRAND_NEEDS_UPDATE = "brand-needs-update";
const BUCKET = "coach-brand";
const missing = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST202" || e?.code === "42883";

interface BrandRow { business_name: string; accent: string; logo_path: string | null; shown: boolean; from_gym: boolean }

const fromRow = (r: BrandRow): Brand => ({ businessName: r.business_name, accent: isAccent(r.accent) ? r.accent : "apex", logoPath: r.logo_path, on: r.shown });
const publicUrl = (db: SupabaseClient, path: string | null) => (path ? db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null);

async function rows(db: SupabaseClient, coachId: string): Promise<BrandRow[]> {
  const { data, error } = await db.rpc("brand_for_coach", { p_coach: coachId });
  if (error) throw missing(error) ? new Error(BRAND_NEEDS_UPDATE) : new Error(error.message);
  return (data ?? []) as BrandRow[];
}

/** What a client sees: their trainer's brand, or else the gym's. Null (plain APEX) when none is on, or before the SQL is run. */
export async function loadShownBrand(db: SupabaseClient, coachId: string): Promise<ShownBrand | null> {
  try {
    const r = await rows(db, coachId);
    const pick = (gym: boolean) => {
      const x = r.find((b) => b.from_gym === gym);
      return x ? { ...fromRow(x), logo: publicUrl(db, x.logo_path) } : null;
    };
    return shownBrand(pick(false), pick(true));
  } catch {
    return null;
  }
}

export function liveBrand(db: SupabaseClient, coachId: string): BrandApi {
  return {
    async load() {
      const r = await rows(db, coachId);
      const own = r.find((b) => !b.from_gym);
      const gymRow = r.find((b) => b.from_gym);
      const brand = own ? fromRow(own) : emptyBrand();
      return { brand, logo: publicUrl(db, brand.logoPath), gym: gymRow ? shownBrand(null, { ...fromRow(gymRow), logo: publicUrl(db, gymRow.logo_path) }) : null };
    },
    async save(b) {
      const problem = brandProblem(b);
      if (problem) throw new Error(problem);
      const { error } = await db.from("coach_brand").upsert({
        coach_id: coachId, business_name: b.businessName.trim(), accent: b.accent, logo_path: b.logoPath, shown: b.on, updated_at: new Date().toISOString(),
      });
      if (error) throw missing(error) ? new Error(BRAND_NEEDS_UPDATE) : new Error(error.message);
    },
    async uploadLogo(png) {
      const path = logoPath(coachId, Date.now());
      const { error } = await db.storage.from(BUCKET).upload(path, png, { contentType: "image/png", upsert: false });
      if (error) throw new Error(/bucket not found/i.test(error.message) ? "Logos aren't switched on yet: run the brand SQL step." : `Couldn't upload the logo: ${error.message}`);
      return { path, url: publicUrl(db, path)! };
    },
    async dropLogo(path) {
      await db.storage.from(BUCKET).remove([path]);
    },
  };
}

/* ───────────── demo: kept in this browser ───────────── */

const KEY = "apex-brand-v1";
interface DemoBrand { brand: Brand; logo: string | null }
const readDemo = (): DemoBrand | null => {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as DemoBrand) : null; } catch { return null; }
};
const brandListeners = new Set<() => void>();

/** Demo: the brand the coach side saved, so the client side of the demo shows it too. */
export function demoShownBrand(): ShownBrand | null {
  const d = readDemo();
  return d ? shownBrand({ ...d.brand, logo: d.logo }, null) : null;
}
export const onDemoBrandChange = (fn: () => void) => { brandListeners.add(fn); return () => { brandListeners.delete(fn); }; };

export function demoBrand(): BrandApi {
  return {
    async load() {
      const d = readDemo();
      return { brand: d?.brand ?? emptyBrand(), logo: d?.logo ?? null, gym: null };
    },
    async save(b) {
      const problem = brandProblem(b);
      if (problem) throw new Error(problem);
      const logo = b.logoPath ? demoLogos.get(b.logoPath) ?? readDemo()?.logo ?? null : null;
      try { localStorage.setItem(KEY, JSON.stringify({ brand: { ...b, businessName: b.businessName.trim() }, logo })); } catch { /* this visit only */ }
      brandListeners.forEach((f) => f());
    },
    async uploadLogo(png) {
      // A small PNG fits in local storage as a data link, so the demo keeps it between visits.
      const url = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(png); });
      const path = logoPath("demo", Date.now());
      demoLogos.set(path, url);
      return { path, url };
    },
    async dropLogo(path) {
      demoLogos.delete(path);
    },
  };
}
const demoLogos = new Map<string, string>();
