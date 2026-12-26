import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { type Message, toMessage } from "./search";

type Paseo = PluginHandlerContext["paseo"];
type Timeline = ReturnType<Paseo["agents"]["ref"]>["timeline"];
type Page = Awaited<ReturnType<Timeline["refetch"]>>;

interface CachedHistory {
  epoch: string;
  maxSeq: number;
  readAt: number;
  messages: Message[];
}

const PAGE_LIMIT = 1000;
/** The last messages can still grow while a reply streams, so read them again. */
const OVERLAP = 3;
const MAX_CACHED_CHATS = 200;
/** Typing sends several searches in a row. They share one read. */
export const FRESH_MS = 3_000;

class HistoryReplacedError extends Error {
  constructor() {
    super("The chat changed while it was being read.");
  }
}

const cache = new Map<string, CachedHistory>();
const pending = new Map<string, Promise<Message[]>>();

/** All messages of a chat, oldest first. Tool calls and reasoning are left out. */
export function loadMessages(paseo: Paseo, agentId: string): Promise<Message[]> {
  const running = pending.get(agentId);
  if (running) return running;
  const load = refresh(paseo, agentId)
    .catch((error: unknown) => {
      // The history can be replaced halfway through a read. A second read sees the new one.
      if (error instanceof HistoryReplacedError) return refresh(paseo, agentId);
      throw error;
    })
    .finally(() => pending.delete(agentId));
  pending.set(agentId, load);
  return load;
}

/** What was read last, without asking the daemon. */
export function cachedMessages(agentId: string): Message[] | undefined {
  return cache.get(agentId)?.messages;
}

export function clearHistory(): void {
  cache.clear();
}

async function refresh(paseo: Paseo, agentId: string): Promise<Message[]> {
  const cached = cache.get(agentId);
  if (cached && Date.now() - cached.readAt < FRESH_MS) return cached.messages;
  const { timeline } = paseo.agents.ref(agentId);
  if (cached && (await catchUp(timeline, cached))) return cached.messages;

  const bySeq = new Map<number, Message>();
  let page = await timeline.refetch({
    direction: "tail",
    limit: PAGE_LIMIT,
    projection: "projected",
  });
  const { epoch, window } = page;
  for (;;) {
    if (page.error) throw new Error(page.error);
    if (page.epoch !== epoch) throw new HistoryReplacedError();
    for (const message of messagesOf(page)) bySeq.set(message.seq, message);
    const cursor = page.startCursor;
    if (!page.hasOlder || !cursor) break;
    const older = await timeline.refetch({
      direction: "before",
      cursor,
      limit: PAGE_LIMIT,
      projection: "projected",
    });
    if (older.startCursor && older.startCursor.seq >= cursor.seq) break;
    page = older;
  }

  const messages = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  cache.delete(agentId);
  cache.set(agentId, { epoch, maxSeq: window.maxSeq, readAt: Date.now(), messages });
  for (const oldest of cache.keys()) {
    if (cache.size <= MAX_CACHED_CHATS) break;
    cache.delete(oldest);
  }
  return messages;
}

/** Adds what is new since the last read. Returns false when the whole chat must be read again. */
async function catchUp(timeline: Timeline, cached: CachedHistory): Promise<boolean> {
  const overlap = cached.messages.slice(-OVERLAP).filter((message) => message.seq > 1);
  const from = overlap[0];
  if (!from) return false;
  let cursor = { epoch: cached.epoch, seq: from.seq - 1 };
  const added = new Map<number, Message>();
  for (;;) {
    const page = await timeline.refetch({
      direction: "after",
      cursor,
      limit: PAGE_LIMIT,
      projection: "projected",
    });
    if (page.error || page.epoch !== cached.epoch) return false;
    if (page.reset || page.staleCursor || page.gap) return false;
    // A rewind removed earlier messages.
    if (page.retirements?.some((retirement) => retirement.seq > cached.maxSeq)) return false;
    for (const message of messagesOf(page)) added.set(message.seq, message);
    const end = page.endCursor;
    if (!page.hasNewer) {
      // A rewind removes the end of a chat. Then these are gone, and earlier ones may be too.
      if (!overlap.every((message) => added.has(message.seq))) return false;
      cached.messages = [
        ...cached.messages.filter((message) => message.seq < from.seq),
        ...[...added.values()].filter((message) => message.seq >= from.seq),
      ].sort((a, b) => a.seq - b.seq);
      cached.maxSeq = page.window.maxSeq;
      cached.readAt = Date.now();
      return true;
    }
    if (!end || end.seq <= cursor.seq) return false;
    cursor = end;
  }
}

function messagesOf(page: Page): Message[] {
  return page.entries.flatMap(({ item, seqStart, timestamp }) => {
    if (item.type !== "user_message" && item.type !== "assistant_message") return [];
    if (!item.text.trim()) return [];
    const role = item.type === "user_message" ? "user" : "assistant";
    return [toMessage({ seq: seqStart, role, time: timestamp, text: item.text })];
  });
}
