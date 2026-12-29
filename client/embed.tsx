import { type PluginClientContext, useAgents } from "@getpaseo/plugin/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ComponentType, useEffect, useMemo, useSyncExternalStore } from "react";
import { FinderPanel, type FinderProps } from "./finder-panel";
import { OwnRpc } from "./rpc";

// Other plugins find the finder here. Each connected host adds its own entry.
// Keep the key, has() and the props compatible with released plugins.
const KEY = Symbol.for("paseo-chat-finder.embed");

export interface EmbeddedFinderProps {
  agentId: string;
  hostId?: string;
  theme: FinderProps["theme"];
  /** Called with `agentId` to return to its chat, or with another chat's ID to open that one. */
  openChat: (agentId: string) => void;
}
export interface EmbeddedFinder {
  /** Match the card's host, or check the agent when only its ID is available. */
  has(agentId: string, hostId?: string): Promise<boolean>;
  Finder: ComponentType<EmbeddedFinderProps>;
}

export function offerFinder(client: PluginClientContext) {
  let active = true;
  let host: string | undefined;
  let pending: Promise<string> | undefined;
  const listeners = new Set<() => void>();
  const subscribe = (notify: () => void) => {
    listeners.add(notify);
    return () => { listeners.delete(notify); };
  };
  const snapshot = () => active ? host : null;
  function identify() {
    // Cache only the installation's ID, not the directory of other hosts.
    pending ??= client.paseo.hosts.list().then(({ self }) => {
      host = self.serverId;
      for (const notify of listeners) notify();
      return host;
    }).catch(error => { pending = undefined; throw error; });
    return pending;
  }
  const rpc: PluginClientContext["rpc"] = (contract, input) =>
    active ? client.rpc(contract, input) : Promise.reject(new Error("Chat Finder stopped"));
  // Apart from the other plugin's cache and from other hosts.
  const queries = new QueryClient();
  function VerifiedFinder({ agentId, hostId, theme, openChat }: EmbeddedFinderProps) {
    const installation = useSyncExternalStore(subscribe, snapshot);
    useEffect(() => {
      if (installation === undefined && active) void identify().catch(() => {});
    }, [installation]);
    const params = useMemo(() => ({ agentId }), [agentId]);
    const navigation = useMemo(
      () => ({ openAgent: (target: { agentId: string }) => openChat(target.agentId) }),
      [openChat],
    );
    if (!installation || hostId !== installation) return null;
    return (
      <QueryClientProvider client={queries}>
        <OwnRpc.Provider value={rpc}>
          <FinderPanel theme={theme} params={params} navigation={navigation} revision={0} />
        </OwnRpc.Provider>
      </QueryClientProvider>
    );
  }
  // ID-only callers may skip has() when just one finder is installed. One
  // installation does not imply there is only one connected host.
  function ByAgent(props: EmbeddedFinderProps) {
    const matches = useAgents({ where: agent => agent.id === props.agentId });
    return matches.length === 1 ? <VerifiedFinder {...props} hostId={matches[0].hostId} /> : null;
  }
  function Finder(props: EmbeddedFinderProps) {
    return props.hostId === undefined ? <ByAgent {...props} /> : <VerifiedFinder {...props} />;
  }
  const entry: EmbeddedFinder = {
    async has(agentId, hostId) {
      if (!active || !agentId) return false;
      try {
        if (hostId !== undefined) {
          // A card already identifies its host. Do not send its agent ID to
          // other hosts or fetch entire histories to discover the installation.
          const id = await identify();
          return active && id === hostId;
        }
        const result = await client.paseo.agents.ref(agentId).refresh();
        return active && result?.agent.id === agentId;
      } catch {
        return false;
      }
    },
    Finder,
  };
  const shared = globalThis as unknown as Record<symbol, Set<EmbeddedFinder> | undefined>;
  const entries = (shared[KEY] ??= new Set());
  entries.add(entry);
  return () => {
    if (!active) return;
    active = false;
    entries.delete(entry);
    for (const notify of listeners) notify();
    listeners.clear();
    queries.clear();
  };
}
