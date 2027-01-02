import { useEffect, useRef, type RefObject } from "react";
import { create } from "zustand";
import { agentSessionOf } from "../agentSession";
import { collectTerminals, type PaneNode } from "../paneTree";

// Claude tabs to move to another account, asked for outside their project's
// view (from the sidebar's account menus) and carried out by that view.
interface ClaudeTabMove {
  projectName: string;
  // Terminals, or the conversations of tabs that had none when it was asked.
  ids: string[];
  account: string;
  // The conversations of those a project has yet to bring back, which may take
  // new terminals.
  sessions?: Record<string, string | undefined>;
}

interface ClaudeTabMovesState {
  pending: ClaudeTabMove[];
}

export const useClaudeTabMoves = create<ClaudeTabMovesState>(() => ({ pending: [] }));

export function requestClaudeTabMoves(
  projectName: string,
  ids: string[],
  account: string,
  sessions?: ClaudeTabMove["sessions"],
): void {
  useClaudeTabMoves.setState((s) => ({
    pending: [...s.pending, { projectName, ids, account, ...(sessions && { sessions }) }],
  }));
}

// Runs the project's requested moves one tab at a time: each move swaps a
// terminal in the tab tree, and two swaps in flight could each start from a
// tree without the other. A project opened for its move brings its tabs back
// first.
export function useClaudeTabMoveRequests(
  projectName: string,
  { treeRef, restoreSettled }: { treeRef: RefObject<PaneNode | null>; restoreSettled: RefObject<Promise<void>> },
  move: (terminalId: string, account: string) => Promise<void>,
): void {
  const pending = useClaudeTabMoves((s) => s.pending);
  const moveRef = useRef(move);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    moveRef.current = move;
  }, [move]);

  useEffect(() => {
    const mine = useClaudeTabMoves.getState().pending.filter((m) => m.projectName === projectName);
    if (mine.length === 0) return;
    useClaudeTabMoves.setState((s) => ({ pending: s.pending.filter((m) => m.projectName !== projectName) }));
    const moveTab = async (id: string, session: string, account: string) => {
      await restoreSettled.current;
      const tabs = treeRef.current ? collectTerminals(treeRef.current) : [];
      const tab = tabs.find((t) => t.id === id) ?? tabs.find((t) => agentSessionOf(t)?.sessionId === session);
      if (tab) await moveRef.current(tab.id, account);
    };
    for (const { ids, account, sessions } of mine) {
      for (const id of ids) {
        queue.current = queue.current.then(() => moveTab(id, sessions?.[id] ?? id, account)).catch(() => {});
      }
    }
  }, [pending, projectName, treeRef, restoreSettled]);
}
