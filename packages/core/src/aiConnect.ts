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

/** What the assistant can read. Shown to the coach so they know exactly what they're sharing. */
export const AI_TOOLS: { name: string; title: string; note: string }[] = [
  { name: "list_clients", title: "Your clients", note: "Names, goals, last workout, workouts this week and this month, last check-in" },
  { name: "clients_not_trained", title: "Who hasn't trained", note: "Clients with no finished workout in a number of days" },
  { name: "client_workouts", title: "Workouts done", note: "Finished sessions with every exercise, set, weight, reps and RPE" },
  { name: "client_nutrition", title: "Food logs", note: "Calories and macros each day against their targets" },
  { name: "client_check_ins", title: "Check-ins", note: "Weight, energy, mood, sleep and their notes" },
];

export const AI_EXAMPLE_QUESTIONS = [
  "Which clients haven't trained in 7 days?",
  "How did Priya do this week?",
  "Who is under their protein target most days?",
  "Summarise everyone's check-ins from the last fortnight.",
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
