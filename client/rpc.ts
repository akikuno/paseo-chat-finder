import { type PluginClientContext, useRpc as useHostRpc } from "@getpaseo/plugin/client";
import { createContext, useContext, useMemo } from "react";

/** Set where another plugin shows the finder: Paseo's own hook would call that plugin there. */
export const OwnRpc = createContext<PluginClientContext["rpc"] | null>(null);

export const useRpc: typeof useHostRpc = (contract) => {
  const host = useHostRpc(contract);
  const own = useContext(OwnRpc);
  return useMemo(() => (own ? (input) => own(contract, input) : host), [own, host, contract]);
};
