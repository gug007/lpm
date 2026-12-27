import { useMemo } from "react";
import { useAppStore } from "../store/app";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import type { StatusEntry } from "../types";
import { usePaneStatus, type PaneAgentStatus } from "./usePaneStatus";

const NONE: StatusEntry[] = [];

/** What the agent in one tab of any project is doing, or how the turn the user
 *  already saw ended. Null for a plain shell, and for a tab of a project that
 *  isn't open yet. */
export function useTabAgentStatus(
  projectName: string,
  terminalId: string | undefined,
): { status: PaneAgentStatus; seen: boolean } | null {
  const global = projectName === GLOBAL_TERMINALS_KEY;
  const project = useAppStore((s) => (global ? undefined : s.projects.find((p) => p.name === projectName)));
  const globalLive = useGlobalAgentStatus((s) => (global ? s.entries : NONE));
  const globalSeen = useGlobalAgentStatus((s) => (global ? s.seen : NONE));
  const live = global ? globalLive : (project?.statusEntries ?? NONE);
  const seen = global ? globalSeen : (project?.seenEntries ?? NONE);
  const status = usePaneStatus(live, seen);
  return useMemo(() => {
    if (!terminalId) return null;
    const working = status.agents.get(terminalId);
    if (working) return { status: working, seen: false };
    const finished = status.finished.get(terminalId);
    return finished ? { status: finished, seen: true } : null;
  }, [status, terminalId]);
}
