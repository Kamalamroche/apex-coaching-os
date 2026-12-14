import { inviteMessage, inviteShareLinks, INVITE_SUBJECT } from "@apex/core";
import { Icons } from "@apex/ui";
import { useMemo, useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { qrSvg } from "../poster";

/**
 * Send a new client their invite in one tap: WhatsApp, text message, email, the phone's own share sheet
 * (Instagram and the rest), a copied message, or a QR code to scan in person. APEX sends nothing itself:
 * each button opens the coach's own app with the message written.
 */
export function InviteShare({ link, onRefresh, say }: { link: string; onRefresh?: () => void; say: (m: string) => void }) {
  const { coachName } = useAppInfo();
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [edited, setEdited] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const written = inviteMessage({ link, coachName, firstName });
  const message = edited ?? written;
  const to = inviteShareLinks(message, { phone, email });
  const qrCode = useMemo(() => (qr ? qrSvg(link) : ""), [qr, link]);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); say(done); } catch { say("Couldn't copy here. Press and hold the message to copy it."); }
  };
  const share = async () => {
    if (!canShare) return copy(message, "Message copied. Paste it into Instagram or any app.");
    try { await navigator.share({ title: INVITE_SUBJECT, text: message }); } catch { /* closed the share sheet */ }
  };

  return (
    <div className="card inv">
      <div className="inv-head">
        <div><div className="h3">Send the invite</div><div className="tiny">One tap opens your own app with the message written. The link works once.</div></div>
        <span className="mi c2"><Icons.send /></span>
      </div>

      <div className="inv-to">
        <label><span className="tiny">First name</span><input className="field" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Priya" autoComplete="off" /></label>
        <label><span className="tiny">Mobile (optional)</span><input className="field" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07700 900123" autoComplete="off" /></label>
        <label><span className="tiny">Email (optional)</span><input className="field" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="priya@email.com" autoComplete="off" /></label>
      </div>

      <label className="inv-msg">
        <span className="tiny">Message {edited !== null && <button type="button" className="link" onClick={() => setEdited(null)}>Reset</button>}</span>
        <textarea className="field" rows={5} value={message} onChange={(e) => setEdited(e.target.value)} aria-label="Invite message" />
      </label>

      <div className="inv-ways">
        <a className="inv-way" href={to.whatsapp} target="_blank" rel="noreferrer"><span className="mi c3"><Icons.chat /></span><b>WhatsApp</b></a>
        <a className="inv-way" href={to.sms}><span className="mi c1"><Icons.phone /></span><b>Text message</b></a>
        <a className="inv-way" href={to.email}><span className="mi c4"><Icons.mail /></span><b>Email</b></a>
        <button type="button" className="inv-way" onClick={() => void share()}><span className="mi c2"><Icons.share /></span><b>Instagram and more</b></button>
        <button type="button" className="inv-way" onClick={() => void copy(message, "Message copied")}><span className="mi c1"><Icons.copy /></span><b>Copy message</b></button>
        <button type="button" className={`inv-way${qr ? " on" : ""}`} onClick={() => setQr((v) => !v)} aria-pressed={qr}><span className="mi c3"><Icons.qr /></span><b>QR code</b></button>
      </div>

      {qr && (
        <div className="inv-qr">
          <div className="inv-qr-code" dangerouslySetInnerHTML={{ __html: qrCode }} />
          <div className="small">With them in person? They point their phone camera here and the invite opens.</div>
        </div>
      )}

      <div className="inv-link">
        <input className="field num" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
        <button type="button" className="btn ghost" onClick={() => void copy(link, "Invite link copied")}><Icons.link width={15} height={15} /> Copy link</button>
      </div>
      {onRefresh && <button className="link" style={{ alignSelf: "flex-start" }} onClick={onRefresh}>They've joined? Refresh the list</button>}
    </div>
  );
}
