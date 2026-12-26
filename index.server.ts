import type { PluginServerContext } from "@getpaseo/plugin/server";
import { clearSweep, findInAllChats } from "./server/all-chats";
import { clearHistory, loadMessages } from "./server/history";
import { find, readAround } from "./server/search";
import { findRpc, readRpc } from "./shared/messages";

export default function contribute(server: PluginServerContext) {
  server.handle(findRpc, async ({ agentId, ...options }, { paseo }) => {
    if (!agentId) return findInAllChats(paseo, options);
    const messages = await loadMessages(paseo, agentId);
    return { ...find([{ agentId, name: null, messages }], options), progress: null };
  });
  server.handle(readRpc, async ({ agentId, ...options }, { paseo }) =>
    readAround(await loadMessages(paseo, agentId), options),
  );
  return () => {
    clearSweep();
    clearHistory();
  };
}
