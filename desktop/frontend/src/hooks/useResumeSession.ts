import { useCallback, useEffect, useState, type RefObject } from "react";
import { hiddenSessionKey, type SessionRow } from "../agentSessions";
import { closedSessions, subscribeClosedSessions } from "../closedSessions";
import type { TerminalViewHandle } from "../components/TerminalView";
import {
  clearHiddenSessions,
  getProjectTerminals,
  hideSession,
  saveProjectTerminals,
  type PersistedHistoryEntry,
} from "../terminals";

// Past conversations of a project, or of the Terminals page, and picking one up
// again: what its closed tabs left behind, the rows the user has hidden, and
// everything the Resume session list needs once it is open. `showTerminal`
// brings the tabs back from whatever covers them.
export function useResumeSession(
  projectName: string,
  terminalRef: RefObject<TerminalViewHandle | null>,
  terminalCount: number,
  showTerminal: () => void,
) {
  const [history, setHistory] = useState<PersistedHistoryEntry[]>(() => closedSessions(projectName));
  const [hidden, setHidden] = useState<ReadonlySet<string>>(
    () => new Set(getProjectTerminals(projectName).hiddenSessions ?? []),
  );
  const [openSessions, setOpenSessions] = useState<Map<string, string> | null>(null);

  // Undo can bring a tab back while the picker is open, and its row then goes to
  // that tab rather than start a second agent.
  useEffect(() => {
    setHistory(closedSessions(projectName));
    setOpenSessions((shown) => shown && (terminalRef.current?.liveAgentSessions() ?? shown));
  }, [projectName, terminalCount, terminalRef]);

  // A tab closed behind the undo toast files its session once that ends, with no
  // tree change to re-run the effect above.
  useEffect(
    () => subscribeClosedSessions(() => setHistory(closedSessions(projectName))),
    [projectName],
  );

  // Read when the picker opens: which conversations are already on screen, so it
  // can offer their tab instead of a duplicate agent, and which rows the user has
  // hidden.
  const open = useCallback(() => {
    setHidden(new Set(getProjectTerminals(projectName).hiddenSessions ?? []));
    setOpenSessions(terminalRef.current?.liveAgentSessions() ?? new Map());
  }, [projectName, terminalRef]);
  const close = useCallback(() => setOpenSessions(null), []);

  const resume = useCallback(
    (row: SessionRow) => {
      close();
      showTerminal();
      terminalRef.current?.resumeFromHistory({
        label: row.label,
        sessionTitle: row.title,
        sessionTitleId: row.sessionTitleId,
        sessionTitleSource: row.sessionTitleSource,
        resumeCmd: row.resumeCmd,
        actionName: row.actionName,
        closedAt: row.updatedAt,
      });
    },
    [close, showTerminal, terminalRef],
  );

  const focusTerminal = useCallback(
    (terminalId: string) => {
      close();
      showTerminal();
      terminalRef.current?.focusTerminalById(terminalId);
    },
    [close, showTerminal, terminalRef],
  );

  // Only which row is hidden is remembered. Its transcript and what its closed
  // tab left both stay, so Restore brings back every one.
  const hide = useCallback(
    async (row: SessionRow) => {
      const next = hideSession(getProjectTerminals(projectName), hiddenSessionKey(row));
      await saveProjectTerminals(projectName, next);
      setHidden(new Set(next.hiddenSessions ?? []));
    },
    [projectName],
  );

  const restoreHidden = useCallback(async () => {
    const next = clearHiddenSessions(getProjectTerminals(projectName));
    await saveProjectTerminals(projectName, next);
    setHidden(new Set(next.hiddenSessions ?? []));
  }, [projectName]);

  return {
    history,
    hidden,
    open,
    resume,
    /** The list's props while it is open. */
    list: openSessions && {
      projectName,
      history,
      openSessions,
      hidden,
      onResume: resume,
      onFocusTerminal: focusTerminal,
      onHide: hide,
      onRestoreHidden: restoreHidden,
      onClose: close,
    },
  };
}
