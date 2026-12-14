import { BRAND_NAME_MAX, LOGO_MAX_BYTES, brandProblem, emptyBrand, fitInside, logoProblem, type Brand, type ShownBrand } from "@apex/core";
import { AccentPicker, BackLink, BrandPreview, Icons } from "@apex/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { BRAND_NEEDS_UPDATE, demoBrand, liveBrand } from "../../data/brand";
import type { CoachLiveProps } from "../CoachApp";

/** Turns any picture into a PNG that fits a 512 px box (transparent edges kept), so every logo is small and safe. */
async function toLogoPng(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("That picture couldn't be read.")); i.src = url; });
    const size = fitInside(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = size.w; c.height = size.h;
    c.getContext("2d")!.drawImage(img, 0, 0, size.w, size.h);
    const png = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!png) throw new Error("That picture couldn't be read.");
    if (png.size > LOGO_MAX_BYTES) throw new Error("That logo is still over 1 MB after resizing. Try a simpler picture.");
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Coach: their business name, logo and colour on the client app, with a live preview. */
export function CoachBrand({ live, onBack, say }: { live?: CoachLiveProps; onBack: () => void; say: (m: string) => void }) {
  const { mode, coachName } = useAppInfo();
  const api = useMemo(() => (mode === "live" && live ? liveBrand(live.db, live.coachId) : demoBrand()), [mode, live]);
  const [saved, setSaved] = useState<Brand | null>(null);
  const [b, setB] = useState<Brand>(emptyBrand());
  const [logo, setLogo] = useState<string | null>(null);
  const [gym, setGym] = useState<ShownBrand | null>(null);
  const [needsSql, setNeedsSql] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  /* Logos uploaded on this page but not saved: removed again if replaced. */
  const fresh = useRef<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let on = true;
    api.load().then(
      (r) => { if (!on) return; setSaved(r.brand); setB(r.brand); setLogo(r.logo); setGym(r.gym); },
      (e: Error) => { if (!on) return; if (e.message === BRAND_NEEDS_UPDATE) setNeedsSql(true); else setError(e.message); setSaved(emptyBrand()); },
    );
    return () => { on = false; };
  }, [api]);

  const set = (p: Partial<Brand>) => { setB((x) => ({ ...x, ...p })); setError(null); };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const problem = logoProblem(file);
    if (problem) return setError(problem);
    setBusy(true); setError(null);
    try {
      const png = await toLogoPng(file);
      const up = await api.uploadLogo(png);
      fresh.current.push(up.path);
      set({ logoPath: up.path });
      setLogo(up.url);
    } catch (x) { setError((x as Error).message); }
    setBusy(false);
  };
  const changed = !!saved && JSON.stringify(saved) !== JSON.stringify(b);
  const save = async () => {
    const problem = brandProblem(b);
    if (problem) return setError(problem);
    setBusy(true); setError(null);
    try {
      await api.save(b);
      // Tidy up: the old logo and any picked but replaced ones.
      const keep = b.logoPath;
      for (const p of [...fresh.current, saved?.logoPath]) if (p && p !== keep) void api.dropLogo(p).catch(() => {});
      fresh.current = [];
      setSaved(b);
      say(b.on ? "Your brand is on. Clients see it next time they open the app." : "Saved. Clients still see plain APEX until you switch your brand on.");
    } catch (x) { setError((x as Error).message === BRAND_NEEDS_UPDATE ? "This needs one SQL step in Supabase first." : (x as Error).message); }
    setBusy(false);
  };

  if (!saved) return <div className="full"><BackLink onClick={onBack}>Business</BackLink><h1 className="h1">Loading…</h1></div>;

  return (
    <div className="full brand-page">
      <BackLink onClick={onBack}>Business</BackLink>
      <div>
        <div className="eyebrow">Business</div>
        <h1 className="h1" style={{ marginTop: 4 }}>Your brand</h1>
        <p className="small" style={{ margin: "4px 0 0", maxWidth: 560 }}>Your clients see your logo, business name and colour in their app instead of APEX. Everything else works exactly the same.</p>
      </div>
      {needsSql && <div className="card small">Your brand is one step away: run the brand SQL step in Supabase, then reload this page.</div>}
      <div className="brand-grid">
        <div className="card brand-form">
          <label className="brand-field">
            <span className="eyebrow">Business name</span>
            <input className="field" value={b.businessName} maxLength={BRAND_NAME_MAX} placeholder={`e.g. ${coachName} Strength`} onChange={(e) => set({ businessName: e.target.value })} />
            <span className="tiny">Shown in the top bar next to your logo. Up to {BRAND_NAME_MAX} characters.</span>
          </label>

          <div className="brand-field">
            <span className="eyebrow">Logo</span>
            <div className={`brand-drop${over ? " over" : ""}${busy ? " busy" : ""}`} role="button" tabIndex={0}
              onClick={() => input.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files[0]); }}>
              {logo && b.logoPath ? <img src={logo} alt="Your logo" /> : <Icons.upload width={20} height={20} />}
              <span><b>{logo && b.logoPath ? "Replace logo" : "Add your logo"}</b><br /><span className="tiny">PNG, JPEG or WebP. A square or wide logo on a clear background looks best.</span></span>
            </div>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            {b.logoPath && <button className="link small" style={{ alignSelf: "flex-start" }} onClick={() => { set({ logoPath: null }); setLogo(null); }}>Remove logo</button>}
          </div>

          <div className="brand-field">
            <span className="eyebrow">Colour</span>
            <AccentPicker value={b.accent} onChange={(accent) => set({ accent })} />
            <span className="tiny">Used for buttons, highlights and the open tab. Each colour is checked for light and dark mode.</span>
          </div>

          <label className="brand-switch">
            <input type="checkbox" role="switch" checked={b.on} onChange={(e) => set({ on: e.target.checked })} />
            <span><b>Show my brand to clients</b><br /><span className="tiny">Off keeps plain APEX for everyone while you get it right.</span></span>
          </label>

          {gym && <p className="xl-note" style={{ margin: 0 }}>Your gym's brand, <b>{gym.name || "its logo"}</b>, shows to your clients unless you switch yours on.</p>}
          <p className="xl-note" style={{ margin: 0 }}>If you own a gym in APEX, this brand also covers your trainers' clients, unless a trainer switches on their own.</p>
          {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }}>{error}</p>}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn act" disabled={busy || needsSql || !changed} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
            {changed && <button className="btn ghost" disabled={busy} onClick={() => { setB(saved); setError(null); }}>Undo changes</button>}
          </div>
        </div>
        <div className="brand-preview">
          <span className="eyebrow">What your clients see</span>
          <BrandPreview name={b.businessName} logo={b.logoPath ? logo : null} accent={b.accent} on={b.on} />
        </div>
      </div>
    </div>
  );
}
