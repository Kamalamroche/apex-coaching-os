import type { FormReport } from "@apex/core";
import { Icons } from "./icons";
import { Label } from "./primitives";
import "./formReport.css";

/* The one-page form report the coach sends: two strong points, the one fix with a cue, three drills.
   It starts as an AI suggestion; every line is editable, and the client only sees what the coach sends. */

export function FormReportCard({ report: r, onChange, onUse, onPrint }: {
  report: FormReport;
  onChange: (r: FormReport) => void;
  onUse?: () => void;
  onPrint: () => void;
}) {
  const set = (patch: Partial<FormReport>) => onChange({ ...r, ...patch });
  return (
    <section className="fr" aria-label="Form report">
      <header className="fr-head">
        <div>
          <div className="fr-eyebrow">Form report</div>
          <div className="fr-title">{r.exercise}</div>
          <div className="fr-sub">{[r.client, `${r.reps} rep${r.reps === 1 ? "" : "s"}`, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}</div>
        </div>
        {r.score != null && <div className="fr-score"><b>{r.score}</b><span>/100</span></div>}
      </header>

      {r.numbers.length > 0 && (
        <div className="fr-nums">
          {r.numbers.map((n) => <div key={n.label}><small>{n.label}</small><b>{n.value}</b></div>)}
        </div>
      )}

      <div className="fr-block good">
        <div className="fr-h"><span className="fr-ic"><Icons.check width={14} height={14} /></span>What went well</div>
        {r.strengths.map((s, i) => (
          <input key={i} className="fr-in" value={s} maxLength={140} aria-label={`Strong point ${i + 1}`}
            onChange={(e) => set({ strengths: r.strengths.map((x, k) => (k === i ? e.target.value : x)) })} />
        ))}
        {r.strengths.length < 2 && <button className="fr-add" onClick={() => set({ strengths: [...r.strengths, ""] })}><Icons.plus width={12} height={12} /> Add a strong point</button>}
      </div>

      <div className="fr-block fix">
        <div className="fr-h"><span className="fr-ic"><Icons.target width={14} height={14} /></span>One thing to fix</div>
        <input className="fr-in strong" value={r.fix?.title ?? ""} placeholder="Nothing stood out. Keep it exactly like this." maxLength={80} aria-label="The one thing to fix"
          onChange={(e) => set({ fix: { title: e.target.value, cue: r.fix?.cue ?? "" } })} />
        <textarea className="fr-in" rows={2} value={r.fix?.cue ?? ""} placeholder="A cue to try next set" maxLength={240} aria-label="Cue"
          onChange={(e) => set({ fix: { title: r.fix?.title ?? "", cue: e.target.value } })} />
      </div>

      <div className="fr-block">
        <div className="fr-h"><span className="fr-ic"><Icons.train width={14} height={14} /></span>Your 3 drills</div>
        <ol className="fr-drills">
          {r.drills.map((d, i) => (
            <li key={i}>
              <span className="fr-n">{i + 1}</span>
              <div>
                <input className="fr-in strong" value={d.name} maxLength={80} aria-label={`Drill ${i + 1}`} onChange={(e) => set({ drills: r.drills.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                <input className="fr-in" value={d.how} maxLength={100} aria-label={`Drill ${i + 1} sets and reps`} onChange={(e) => set({ drills: r.drills.map((x, k) => (k === i ? { ...x, how: e.target.value } : x)) })} />
              </div>
            </li>
          ))}
        </ol>
      </div>

      <footer className="fr-foot">
        <div className="fr-actions">
          {onUse && <button className="btn act sm" onClick={onUse}><Icons.send width={14} height={14} /> Put it in my reply</button>}
          <button className="btn ghost sm" onClick={onPrint}><Icons.print width={14} height={14} /> Print or save as PDF</button>
        </div>
        <div className="fr-note"><Label kind="ai">AI suggestion</Label><span>Edit any line. Your client only sees what you send.</span></div>
      </footer>
    </section>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A clean A4 page of the report, for printing or saving as a PDF from the browser's print dialog. */
export function formReportPage(r: FormReport, coach = ""): string {
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const li = (s: string) => `<li>${esc(s)}</li>`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(r.exercise)} form report</title><style>
@page{size:A4;margin:18mm}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 "Inter",system-ui,-apple-system,"Segoe UI",sans-serif;color:#121418}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #121418;padding-bottom:14px}
.eb{font:700 11px/1 system-ui;letter-spacing:.14em;text-transform:uppercase;color:#E85A0C}
h1{font:800 34px/1.05 system-ui;letter-spacing:-.01em;text-transform:uppercase;margin:6px 0 4px}
.sub{color:#4E525B}.score{font:800 56px/1 system-ui}.score span{font-size:18px;color:#4E525B}
.nums{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}
.nums div{border:1px solid #E1DED8;border-radius:10px;padding:10px 12px}.nums small{display:block;color:#4E525B;font-size:11px}.nums b{font:700 18px ui-monospace,monospace}
h2{font:700 13px system-ui;letter-spacing:.1em;text-transform:uppercase;margin:22px 0 8px}
.good li::marker{content:"✓  ";color:#15803D}.fix{border-left:4px solid #C62828;background:#F8F7F4;padding:12px 16px;border-radius:0 10px 10px 0}
.fix b{font-size:16px}ol{padding-left:22px}ol li{margin:6px 0}ol li b{display:block}ol li span{color:#4E525B}
.foot{margin-top:28px;padding-top:12px;border-top:1px solid #E1DED8;color:#80848C;font-size:11px;display:flex;justify-content:space-between}
</style></head><body>
<div class="top"><div><div class="eb">Form report</div><h1>${esc(r.exercise)}</h1><div class="sub">${esc([r.client, `${r.reps} rep${r.reps === 1 ? "" : "s"}`, date].filter(Boolean).join(" · "))}</div></div>${r.score != null ? `<div class="score">${r.score}<span>/100</span></div>` : ""}</div>
${r.numbers.length ? `<div class="nums">${r.numbers.map((n) => `<div><small>${esc(n.label)}</small><b>${esc(n.value)}</b></div>`).join("")}</div>` : ""}
<h2>What went well</h2><ul class="good">${r.strengths.filter((s) => s.trim()).map(li).join("")}</ul>
<h2>One thing to fix</h2><div class="fix">${r.fix?.title.trim() ? `<b>${esc(r.fix.title)}</b><br>${esc(r.fix.cue)}` : "Nothing stood out. Keep it exactly like this."}</div>
<h2>Your 3 drills</h2><ol>${r.drills.filter((d) => d.name.trim()).map((d) => `<li><b>${esc(d.name)}</b><span>${esc(d.how)}</span></li>`).join("")}</ol>
<div class="foot"><span>${coach ? `From ${esc(coach)}` : "From your coach"}</span><span>Measured from your video with APEX</span></div>
</body></html>`;
}

/** Opens the print dialog for the report (choose "Save as PDF" there). */
export function printFormReport(r: FormReport, coach = ""): void {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  Object.assign(f.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(f);
  const doc = f.contentDocument;
  if (!doc || !f.contentWindow) { f.remove(); return; }
  doc.open(); doc.write(formReportPage(r, coach)); doc.close();
  setTimeout(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 1000); }, 150);
}
