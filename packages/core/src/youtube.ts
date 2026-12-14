/* YouTube links on exercises. APEX only stores the video id and plays it in YouTube's own embedded player
   (privacy-enhanced youtube-nocookie.com). Nothing is downloaded or re-hosted. */

const ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id from any usual YouTube link (watch, youtu.be, shorts, embed, live, m.), or null. */
export function youtubeId(link: string): string | null {
  const raw = link.trim();
  if (!raw) return null;
  if (ID.test(raw)) return raw;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [first, second] = u.pathname.split("/").filter(Boolean);
    if (first === "watch") id = u.searchParams.get("v");
    else if (first && ["shorts", "embed", "live", "v"].includes(first)) id = second;
  }
  return id && ID.test(id) ? id : null;
}

/** Start time in seconds from "t=1m30s", "t=90" or "start=90", so a clip can open at the right moment. */
export function youtubeStart(link: string): number | null {
  const m = /[?&#](?:t|start)=((?:\d+h)?(?:\d+m)?(?:\d+s?)?)/.exec(link);
  if (!m?.[1]) return null;
  const v = m[1];
  if (/^\d+$/.test(v)) return Number(v);
  const part = (u: string) => Number(new RegExp(`(\\d+)${u}`).exec(v)?.[1] ?? 0);
  const s = part("h") * 3600 + part("m") * 60 + part("s");
  return s || null;
}

/** The official embedded player. No autoplay with sound, YouTube's own controls and branding stay on. */
export const youtubeEmbedUrl = (id: string, start?: number | null): string =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&modestbranding=1${start ? `&start=${start}` : ""}`;

/** YouTube's own thumbnail for the video. */
export const youtubeThumb = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export const youtubeWatchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;

/** YouTube's public oEmbed address: title and channel of a video, no key needed. */
export const youtubeOembedUrl = (id: string): string =>
  `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(id))}`;

export interface YoutubeInfo {
  title: string;
  channel: string;
}

/** Reads an oEmbed answer; null if it isn't one. */
export function parseOembed(json: unknown): YoutubeInfo | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  if (typeof o.title !== "string" || !o.title.trim()) return null;
  return { title: o.title.trim(), channel: typeof o.author_name === "string" ? o.author_name : "" };
}

/** A tidy exercise name from a video title: drops "How to", "| Channel", "(Tutorial)" and the like. */
export function exerciseNameFromTitle(title: string): string {
  let t = title.split(/\s[|•–—-]\s/)[0] ?? title;
  t = t.replace(/[([][^)\]]*[)\]]/g, " ");
  t = t.replace(/^\s*(how to (do|perform)?( an?| the)?|the (perfect|correct|right way to))\s+/i, "");
  t = t.replace(/\b(tutorial|exercise demo|demo|proper form|form guide|technique|explained)\b/gi, " ");
  t = t.replace(/#\w+/g, " ").replace(/\s+/g, " ").trim().replace(/[:,.!?]+$/, "");
  return t.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80);
}
