import { useCallback, useEffect } from "react";
import { isAttended } from "../attention";
import { clearSeenStatus } from "../clearSeenStatus";
import type { StatusKind } from "../components/PaneView";
import { useClearStatusOnInteraction } from "../hooks/useClearStatusOnInteraction";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { STATUS_DONE, STATUS_ERROR, type StatusEntry } from "../types";

const FINISHED: StatusKind[] = [STATUS_DONE, STATUS_ERROR];

const finishedOn = (entries: StatusEntry[], terminalId: string | null) =>
  terminalId ? FINISHED.filter((kind) => entries.some((e) => e.paneID === terminalId && e.value === kind)) : [];

const clear = (terminalId: string, kind: StatusKind) => void clearSeenStatus(GLOBAL_TERMINALS_KEY, terminalId, kind);

/** Retires the support agent's finish once the user has seen it, by the rules of
 *  a tab: at once when they open the window on it, as clicking a tab does, and
 *  with their next click, key or scroll when it lands on the window already
 *  open. `terminalId` is null while the window isn't on screen. */
export function useSupportSeen(terminalId: string | null): void {
  // Joined, so a status refresh draws nothing here unless this changed.
  const finished = useGlobalAgentStatus(
    useCallback((s) => finishedOn(s.entries, terminalId).join(","), [terminalId]),
  );
  useEffect(() => {
    if (!terminalId || !isAttended()) return;
    for (const kind of finishedOn(useGlobalAgentStatus.getState().entries, terminalId)) clear(terminalId, kind);
  }, [terminalId]);
  useClearStatusOnInteraction(terminalId, finished ? (finished.split(",") as StatusKind[]) : [], clear);
}
