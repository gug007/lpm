import { useEffect, useSyncExternalStore } from "react";
import { agentModelCatalogVersion, subscribeAgentModelCatalog } from "../agentModelCatalog";
import { loadAgentModels } from "../agentModelCatalogLoad";

/** Keeps the agents' model lists of the computer `projectName` lives on fresh
 *  while mounted. Returns a number that changes with any list, for memo deps. */
export function useAgentModelCatalog(projectName = ""): number {
  useEffect(() => loadAgentModels(projectName), [projectName]);
  return useSyncExternalStore(subscribeAgentModelCatalog, agentModelCatalogVersion);
}
