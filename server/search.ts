export interface Message {
  seq: number;
  role: "user" | "assistant";
  time: string;
  text: string;
  /** One-line NFKC text for snippets. */
  flat: string;
  /** Lowercase `flat` for matching. */
  key: string;
}

export interface Chat {
  agentId: string;
  name: string | null;
  messages: readonly Message[];
}

export interface Hit {
  agentId: string;
  chat: string | null;
  seq: number;
  role: "user" | "assistant";
  time: string;
  snippet: string;
  repeats: number;
}

const SNIPPET_LENGTH = 160;
const SNIPPET_LEAD = 40;

export function flatten(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function toMessage(input: Pick<Message, "seq" | "role" | "time" | "text">): Message {
  const flat = flatten(input.text);
  return { ...input, flat, key: flat.toLowerCase() };
}

export function queryTerms(query: string): string[] {
  const key = flatten(query).toLowerCase();
  return key ? key.split(" ") : [];
}

export function snippet(message: Message, terms: string[]): string {
  const { flat, key } = message;
  const hits = terms.map((term) => key.indexOf(term)).filter((index) => index >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const start = wholeCharacter(flat, first > SNIPPET_LEAD ? first - SNIPPET_LEAD : 0);
  const end = wholeCharacter(flat, start + SNIPPET_LENGTH);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

/** Moves an index that would cut an emoji in half to its start. */
function wholeCharacter(text: string, index: number): number {
  const code = text.charCodeAt(index);
  return code >= 0xdc00 && code <= 0xdfff ? index - 1 : index;
}

/** Newest first across all chats. Every term must appear. An empty query lists all messages. */
export function find(
  chats: readonly Chat[],
  options: { query: string; mineOnly: boolean; limit: number },
): { total: number; items: Hit[] } {
  const terms = queryTerms(options.query);
  const matched = chats.flatMap((chat) => matchChat(chat, terms, options.mineOnly));
  if (chats.length > 1) matched.sort((a, b) => b.at - a.at);
  return {
    total: matched.length,
    items: matched.slice(0, options.limit).map(({ chat, message, folded }) => ({
      agentId: chat.agentId,
      chat: chat.name,
      seq: message.seq,
      role: message.role,
      time: message.time,
      snippet: snippet(message, terms),
      repeats: folded?.count ?? 1,
    })),
  };
}

interface Match {
  chat: Chat;
  message: Message;
  at: number;
  folded?: { count: number };
}

function matchChat(chat: Chat, terms: string[], mineOnly: boolean): Match[] {
  const repeats = new Map<string, { count: number }>();
  const matched: Match[] = [];
  for (let index = chat.messages.length - 1; index >= 0; index--) {
    const message = chat.messages[index]!;
    if (mineOnly && message.role !== "user") continue;
    if (!terms.every((term) => message.key.includes(term))) continue;
    const match: Match = { chat, message, at: Date.parse(message.time) || 0 };
    // Automated prompts repeat word for word. Browsing shows the latest one with a count.
    if (terms.length === 0 && message.role === "user") {
      const seen = repeats.get(message.key);
      if (seen) {
        seen.count++;
        continue;
      }
      match.folded = { count: 1 };
      repeats.set(message.key, match.folded);
    }
    matched.push(match);
  }
  return matched;
}

export function readAround(
  messages: readonly Message[],
  options: { seq: number; before: number; after: number },
) {
  const index = messages.findIndex((message) => message.seq === options.seq);
  if (index < 0) return { found: false, hasBefore: false, hasAfter: false, messages: [] };
  const start = Math.max(0, index - options.before);
  const end = Math.min(messages.length, index + options.after + 1);
  return {
    found: true,
    hasBefore: start > 0,
    hasAfter: end < messages.length,
    messages: messages
      .slice(start, end)
      .map(({ seq, role, time, text }) => ({ seq, role, time, text })),
  };
}
