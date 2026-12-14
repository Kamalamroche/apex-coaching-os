/* A trainer's own brand on the client app: business name, logo and one accent colour. The accent comes from a
   fixed list of APEX token colours, so text and buttons stay readable in light and dark. A gym's brand (set by its
   owner) covers every trainer in the gym who has no brand of their own.
   Mirrors supabase/migrations/20261218090000_coach_brand.sql. Pure, so it is unit tested. */

export type BrandAccent = "apex" | "royal" | "indigo" | "violet" | "green" | "bronze" | "slate";

export interface BrandAccentDef {
  key: BrandAccent;
  label: string;
  /** Design token behind the colour (no colours outside the token set). */
  token: string;
  /** Its soft tint for selected chips and backgrounds. */
  soft: string;
}

export const BRAND_ACCENTS: readonly BrandAccentDef[] = [
  { key: "apex", label: "APEX orange", token: "var(--act)", soft: "var(--act-soft)" },
  { key: "royal", label: "Royal blue", token: "var(--logo-blue)", soft: "color-mix(in srgb, var(--logo-blue) 14%, transparent)" },
  { key: "indigo", label: "Indigo", token: "var(--blue)", soft: "var(--blue-soft)" },
  { key: "violet", label: "Violet", token: "var(--ai)", soft: "var(--ai-soft)" },
  { key: "green", label: "Green", token: "var(--good)", soft: "var(--good-soft)" },
  { key: "bronze", label: "Bronze", token: "var(--bronze)", soft: "color-mix(in srgb, var(--bronze) 16%, transparent)" },
  { key: "slate", label: "Slate", token: "var(--marble)", soft: "color-mix(in srgb, var(--marble) 16%, transparent)" },
];

export interface Brand {
  /** Shown in the client app's top bar instead of APEX. Empty = the trainer's own name is not shown, APEX stays. */
  businessName: string;
  accent: BrandAccent;
  /** Storage path of the logo, `coachId/logo-<n>.png`. */
  logoPath: string | null;
  /** Off = clients see plain APEX, the brand is kept for later. */
  on: boolean;
}

/** What the client app shows: a brand that is switched on, with a playable logo link. */
export interface ShownBrand {
  name: string;
  logo: string | null;
  accent: BrandAccent;
  /** True when it comes from the trainer's gym rather than the trainer. */
  fromGym: boolean;
}

export const BRAND_NAME_MAX = 40;
export const LOGO_MAX_BYTES = 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** Logos are scaled down in the browser to fit this box before upload. */
export const LOGO_BOX = 512;

export const emptyBrand = (): Brand => ({ businessName: "", accent: "apex", logoPath: null, on: false });

export const isAccent = (v: unknown): v is BrandAccent => BRAND_ACCENTS.some((a) => a.key === v);
export const accentDef = (k: BrandAccent): BrandAccentDef => BRAND_ACCENTS.find((a) => a.key === k) ?? BRAND_ACCENTS[0]!;

export function brandProblem(b: Brand): string | null {
  const n = b.businessName.trim();
  if (n.length > BRAND_NAME_MAX) return `Keep the name under ${BRAND_NAME_MAX} characters.`;
  if (n && n.length < 2) return "Use at least 2 characters for the name.";
  if (!isAccent(b.accent)) return "Pick one of the colours.";
  if (b.on && !n && !b.logoPath) return "Add your business name or a logo first.";
  return null;
}

export function logoProblem(file: { type: string; size: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "Use a PNG, JPEG or WebP picture.";
  if (file.size > 10 * LOGO_MAX_BYTES) return "That picture is over 10 MB. Pick a smaller one.";
  return null;
}

/** A fresh path each time, so phones never show an old cached logo. */
export const logoPath = (coachId: string, n: number): string => `${coachId}/logo-${n}.png`;

/** The width and height to draw a logo at so it fits inside `box` without stretching. */
export function fitInside(w: number, h: number, box = LOGO_BOX): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: box, h: box };
  const s = Math.min(1, box / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

/** CSS variables that recolour the client app. Empty for the APEX default. */
export function accentStyle(k: BrandAccent): Record<string, string> {
  if (k === "apex") return {};
  const a = accentDef(k);
  return { "--act": a.token, "--act-soft": a.soft, "--act-ink": "var(--glass-ink)" };
}

/** "KS" for "Kamal Strength". */
export function brandInitials(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0]![0]! + w[1]![0]! : (w[0] ?? "").slice(0, 2)).toUpperCase();
}

/** The brand a client sees, from their trainer's own brand or else the trainer's gym. */
export function shownBrand(own: (Brand & { logo: string | null }) | null, gym: (Brand & { logo: string | null }) | null): ShownBrand | null {
  const pick = own?.on ? { b: own, fromGym: false } : gym?.on ? { b: gym, fromGym: true } : null;
  if (!pick) return null;
  const name = pick.b.businessName.trim();
  if (!name && !pick.b.logo) return null;
  return { name, logo: pick.b.logo, accent: isAccent(pick.b.accent) ? pick.b.accent : "apex", fromGym: pick.fromGym };
}
