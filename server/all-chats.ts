import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { cachedMessages, FRESH_MS, loadMessages } from "./history";
import { type Chat, find } from "./search";

type Paseo = PluginHandlerContext["paseo"];

interface Sweep {
  chats: { agentId: string; name: string }[];
  read: number;
  failed: number;
  finishedAt: number | null;
  /** Never rejects after the chats are listed. */
  finished: Promise<void>;
}

/** Reads at once. More would compete with the agents that are working. */
const PARALLEL = 2;
/** How long one answer waits. The app asks again while chats are still being read. */
const WAIT_MS = 800;

let current: { started: Promise<Sweep>; sweep?: Sweep } | null = null;

export function clearSweep(): void {
  current = null;
}

export async function findInAllChats(
  paseo: Paseo,
  options: { query: string; mineOnly: boolean; limit: number },
) {
  const sweep = await latestSweep(paseo);
  if (sweep.finishedAt === null) await Promise.race([sweep.finished, wait(WAIT_MS)]);
  const chats: Chat[] = sweep.chats.flatMap(({ agentId, name }) => {
    const messages = cachedMessages(agentId);
    return messages ? [{ agentId, name, messages }] : [];
  });
  return {
    ...find(chats, options),
    progress: {
      read: sweep.read,
      failed: sweep.failed,
      chats: sweep.chats.length,
      done: sweep.finishedAt !== null,
    },
  };
}

/** Decides without awaiting, so that simultaneous searches share one sweep. */
function latestSweep(paseo: Paseo): Promise<Sweep> {
  const finishedAt = current?.sweep?.finishedAt ?? null;
  if (current && (finishedAt === null || Date.now() - finishedAt < FRESH_MS)) {
    return current.started;
  }
  const next: NonNullable<typeof current> = { started: startSweep(paseo) };
  current = next;
  next.started.then(
    (sweep) => {
      next.sweep = sweep;
    },
    () => {
      if (current === next) current = null;
    },
  );
  return next.started;
}

async function startSweep(paseo: Paseo): Promise<Sweep> {
  const chats: Sweep["chats"] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<Paseo["agents"]["list"]>> = await paseo.agents.list({
      sort: [{ key: "updated_at", direction: "desc" }],
      page: cursor ? { limit: 200, cursor } : { limit: 200 },
    });
    for (const { agent, project } of page.entries) {
      // Prompts in a subagent's chat come from its parent agent, not from the user.
      if (agent.labels["paseo.parent-agent-id"]) continue;
      const title = agent.title ?? project?.workspaceName;
      const name = [project?.projectName, title].filter(Boolean).join(" · ");
      chats.push({ agentId: agent.id, name });
    }
    cursor = page.pageInfo.hasMore ? page.pageInfo.nextCursor : null;
  } while (cursor);

  const queue = [...chats];
  const sweep: Sweep = {
    chats,
    read: 0,
    failed: 0,
    finishedAt: null,
    finished: Promise.resolve(),
  };
  async function work() {
    for (let chat = queue.shift(); chat; chat = queue.shift()) {
      try {
        await loadMessages(paseo, chat.agentId);
        sweep.read++;
      } catch (error) {
        sweep.failed++;
        console.error(`Could not read chat ${chat.agentId}:`, error);
      }
    }
  }
  sweep.finished = Promise.all(Array.from({ length: PARALLEL }, work)).then(() => {
    sweep.finishedAt = Date.now();
  });
  return sweep;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
