/** Swipe a message to reply to it: the reply carries a short quote of that message on its first line, so both
    apps (and old app versions, which just show the text) read it the same way. */

const MARK = "↪ ";

/** The quote line for a message: first line only, cut to `max` characters on a word boundary. */
export function quoteLine(text: string, max = 70): string {
  const first = text.replace(/\s+/g, " ").trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The text to send: the quote on its own first line, then the reply. */
export function withQuote(quote: string, reply: string): string {
  return `${MARK}${quoteLine(quote)}\n${reply.trim()}`;
}

/** Splits a sent message back into its quote and reply, or null when it doesn't quote anything. */
export function readQuote(text: string): { quote: string; body: string } | null {
  if (!text.startsWith(MARK)) return null;
  const nl = text.indexOf("\n");
  if (nl < 0) return null;
  const quote = text.slice(MARK.length, nl).trim();
  const body = text.slice(nl + 1).trim();
  return quote && body ? { quote, body } : null;
}
