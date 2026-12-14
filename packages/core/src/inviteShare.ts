// Sending a client their invite link in one tap: a ready-written message and the share addresses
// for WhatsApp, text message and email. Nothing is sent by APEX; each opens the coach's own app.

export interface InviteMessageInput {
  link: string;
  /** The coach's name as clients know them. */
  coachName?: string | null;
  /** The client's first name, to make the message personal. */
  firstName?: string | null;
}

/** "Hi Priya, it's Kamal. Here's your link to join me on APEX…" Short enough for a text message. */
export function inviteMessage({ link, coachName, firstName }: InviteMessageInput): string {
  const hi = firstName?.trim() ? `Hi ${firstName.trim().split(/\s+/)[0]}` : "Hi";
  const me = coachName?.trim() ? `, it's ${coachName.trim().split(/\s+/)[0]}` : "";
  return `${hi}${me}! Here's your link to join me on APEX, where you'll find your training plan, food and check-ins:\n${link}\nOpen it on your phone and sign in with your email. It only takes a minute.`;
}

export const INVITE_SUBJECT = "Your APEX training app";

/** Digits only with the country code, for wa.me: "07700 900123" -> "447700900123" (UK numbers by default). */
export function waPhone(phone: string | null | undefined): string {
  const d = (phone ?? "").replace(/[^\d+]/g, "");
  if (!d) return "";
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return `44${d.slice(1)}`;
  return d;
}

export interface InviteShareLinks {
  whatsapp: string;
  sms: string;
  email: string;
}

/** Addresses that open WhatsApp, Messages or the mail app with the message filled in. */
export function inviteShareLinks(message: string, to: { phone?: string | null; email?: string | null } = {}): InviteShareLinks {
  const text = encodeURIComponent(message);
  const phone = waPhone(to.phone);
  const smsTo = (to.phone ?? "").replace(/[^\d+]/g, "");
  return {
    whatsapp: `https://wa.me/${phone}?text=${text}`,
    // "?&body=" works on both iPhone and Android.
    sms: `sms:${smsTo}?&body=${text}`,
    email: `mailto:${encodeURIComponent((to.email ?? "").trim())}?subject=${encodeURIComponent(INVITE_SUBJECT)}&body=${text}`,
  };
}
