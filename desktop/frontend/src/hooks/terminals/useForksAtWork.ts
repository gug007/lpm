import { useMemo } from "react";
import { collectTerminals, type PaneNode } from "../../paneTree";
import { useAppStore } from "../../store/app";
import { useGlobalAgentStatus } from "../../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import type { StatusEntry } from "../../types";
import { awaitsForkName } from "./sessionTitleLookup";

const workingIn = (entries: StatusEntry[] | undefined, forks: string[]) =>
  forks.filter((id) => entries?.some((entry) => entry.paneID === id)).join("|");

/** The forks without a name of their own whose agent has just been asked
 *  something, one string per set of them. */
export function useForksAtWork(projectName: string, tree: PaneNode | null): string {
  const forks = useMemo(() => (tree ? collectTerminals(tree).filter(awaitsForkName).map((t) => t.id) : []), [tree]);
  const global = projectName === GLOBAL_TERMINALS_KEY;
  const here = useAppStore((s) =>
    global || forks.length === 0 ? "" : workingIn(s.projects.find((p) => p.name === projectName)?.statusEntries, forks),
  );
  const everywhere = useGlobalAgentStatus((s) => (global && forks.length > 0 ? workingIn(s.entries, forks) : ""));
  return here || everywhere;
}
