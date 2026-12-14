// Connect ChatGPT or Claude: the coach makes a personal key, and their AI assistant reads (never changes)
// their own clients' training, food and check-ins through the APEX connector (the `mcp` edge function).

export const AI_KEY_PREFIX = "apex_";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** A new secret key, e.g. apex_3fK9…: 40 random letters and digits (about 238 bits). */
export function makeAiKey(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  let out = "";
  while (out.length < 40) {
    for (const b of random(48)) {
      // 248 = 4 × 62: drop the top values so every character is equally likely.
      if (b < 248 && out.length < 40) out += ALPHABET[b % 62];
    }
  }
  return AI_KEY_PREFIX + out;
}

export const isAiKey = (s: string): boolean => /^apex_[A-Za-z0-9]{40}$/.test(s);

/** Lower-case hex SHA-256: what the database keeps instead of the key. */
export async function hashAiKey(key: string): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The last four characters, so the coach can tell keys apart later. */
export const aiKeyHint = (key: string): string => key.slice(-4);

/** The connector address the coach pastes into ChatGPT or Claude. */
export function connectorUrl(supabaseUrl: string, key: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/mcp/${key}`;
}

/** Hides most of a connector address for display: …/mcp/apex_ab…wxyz */
export function maskConnectorUrl(url: string): string {
  return url.replace(/(apex_[A-Za-z0-9]{2})[A-Za-z0-9]+([A-Za-z0-9]{4})$/, "$1…$2");
}

export interface AiKey {
  id: string;
  label: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export function aiKeyLabelProblem(label: string): string | null {
  const l = label.trim();
  if (!l) return "Give the key a name, like ChatGPT or Claude.";
  if (l.length > 60) return "Keep the name under 60 characters.";
  return null;
}

/** "Used 3 hours ago", "Never used", "Switched off 12 Dec". */
export function aiKeyStatus(k: AiKey, now = new Date()): string {
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (k.revokedAt) return `Switched off ${day(k.revokedAt)}`;
  if (!k.lastUsedAt) return "Never used yet";
  const mins = Math.max(0, Math.round((now.getTime() - new Date(k.lastUsedAt).getTime()) / 60000));
  if (mins < 2) return "Used just now";
  if (mins < 60) return `Used ${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Used ${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `Used ${day(k.lastUsedAt)}`;
}

/** Which assistant a connection is for, read from its name. Null when the name doesn't say. */
export function aiKeyApp(label: string): "Claude" | "ChatGPT" | null {
  if (/claude|anthropic/i.test(label)) return "Claude";
  if (/chat\s*gpt|openai|\bgpt\b/i.test(label)) return "ChatGPT";
  return null;
}

export interface AiConnection {
  /** connected: an assistant has used an address; ready: an address waits for its first use; none: nothing switched on. */
  state: "connected" | "ready" | "none";
  /** The assistants behind the switched-on addresses, e.g. ["Claude", "ChatGPT"]; "AI assistant" when the name doesn't say. */
  apps: string[];
  /** Short words for a badge: "Claude", "Claude and ChatGPT". */
  title: string;
  /** One line for the coach: "Connected to Claude · used 5 minutes ago". */
  line: string;
}

/** The coach's connection at a glance, for the badge on Business and the status card. */
export function aiConnection(keys: AiKey[], now = new Date()): AiConnection {
  const on = keys.filter((k) => !k.revokedAt);
  const apps = [...new Set(on.map((k) => aiKeyApp(k.label) ?? "AI assistant"))];
  const title = apps.length > 1 ? `${apps.slice(0, -1).join(", ")} and ${apps[apps.length - 1]}` : apps[0] ?? "";
  const used = on.filter((k) => k.lastUsedAt).sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""));
  if (used.length) {
    const last = used[0]!;
    return { state: "connected", apps, title, line: `Connected to ${title} · ${aiKeyStatus(last, now).replace(/^Used/, "used")}` };
  }
  if (on.length) return { state: "ready", apps, title, line: `Address made for ${title}. Waiting for its first question.` };
  return { state: "none", apps: [], title: "", line: "Not connected yet" };
}

/** What the assistant can read. Shown to the coach so they know exactly what they're sharing. */
export const AI_TOOLS: { name: string; title: string; note: string }[] = [
  { name: "list_clients", title: "Your clients", note: "Names, goals, last workout, workouts this week and this month, last check-in" },
  { name: "clients_not_trained", title: "Who hasn't trained", note: "Clients with no finished workout in a number of days" },
  { name: "client_workouts", title: "Workouts done", note: "Finished sessions with every exercise, set, weight, reps and RPE" },
  { name: "client_nutrition", title: "Food logs", note: "Calories and macros each day against their targets" },
  { name: "client_check_ins", title: "Check-ins", note: "Weight, energy, mood, sleep and their notes" },
  { name: "client_programme", title: "Current programmes", note: "Every day and exercise of a client's programme" },
];

/** The one thing the assistant can write: a programme draft that waits in Builder for the coach. */
export const AI_WRITE_TOOLS: { name: string; title: string; note: string }[] = [
  { name: "create_programme_draft", title: "Programme drafts", note: "Strength, cardio, mobility or mixed. They wait in Builder until you check and accept them" },
];

/** A programme ChatGPT or Claude wrote, waiting for the coach. `body` is in the APEX programme text format. */
export interface AiDraft {
  id: string;
  name: string;
  body: string;
  note: string | null;
  source: string;
  clientId: string | null;
  createdAt: string;
  usedAt: string | null;
}

/** "3 days a week · 12 exercises" from a draft's text, without the full parser. */
export function aiDraftSummary(body: string): string {
  const lines = body.split("\n");
  const exercises = lines.filter((l) => /\d\s*(?:x|×|sets?)\s*\d/i.test(l)).length;
  const weeks = Math.max(1, lines.filter((l) => /^\s*week\s*\d+/i.test(l)).length);
  const days = lines.filter((l) => /^\s*(day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(l)).length;
  const perWeek = days ? Math.round(days / weeks) : 0;
  return [perWeek ? `${perWeek} day${perWeek === 1 ? "" : "s"} a week` : null, weeks > 1 ? `${weeks} weeks` : null, `${exercises} exercise${exercises === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
}

/** A sample mixed programme for the demo, in the same text format the assistant writes. */
export const SAMPLE_AI_DRAFT_BODY = [
  "Hybrid block 1",
  "Week 1",
  "Monday – Lower strength",
  "A) Back squat 4 x 6 @ 70kg RPE 7, rest 2 min",
  "B1) Romanian deadlift 3 x 10 @ 50kg, rest 90s",
  "B2) Plank 3 x 40s",
  "Wednesday – Engine",
  "A) Rowing 5 x 500m, rest 90s",
  "B) Kettlebell swing 4 x 15 @ 16kg, rest 60s",
  "C) Assault bike 1 x 10 min",
  "Friday – Upper strength",
  "A) Dumbbell bench press 4 x 8 @ 22kg RPE 8, rest 2 min",
  "B) Seated cable row 3 x 12, rest 90s",
  "Saturday – Run and mobility",
  "A) Treadmill run 1 x 5km",
  "B) World's greatest stretch 2 x 5 each side",
  "C) Pigeon stretch 2 x 60s",
].join("\n");

export const AI_EXAMPLE_QUESTIONS = [
  "Which clients haven't trained in 7 days?",
  "How did Priya do this week?",
  "Who is under their protein target most days?",
  "Summarise everyone's check-ins from the last fortnight.",
  "Write Priya a 4-week hybrid block: 2 strength days, 1 engine day, 1 run with mobility.",
  "Look at Marcus's programme and draft his next block.",
];

export interface AiSetupStep { app: "Claude" | "ChatGPT"; steps: string[] }

export const AI_SETUP: AiSetupStep[] = [
  {
    app: "Claude",
    steps: [
      "Open claude.ai, then Customize (or Settings) › Connectors.",
      "Choose Add custom connector.",
      "Name it APEX and paste your connector address. Leave the advanced settings empty.",
      "In a chat, switch APEX on from the tools menu and ask a question.",
    ],
  },
  {
    app: "ChatGPT",
    steps: [
      "Open chatgpt.com, then Settings › Apps (or Connectors) › Advanced settings, and turn on Developer mode.",
      "Back in Apps, choose Create app.",
      "Name it APEX, paste your connector address and pick No authentication.",
      "In a chat, choose Developer mode from the + menu, tick APEX and ask a question.",
    ],
  },
];
