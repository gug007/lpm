import { useMemo, useRef } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { setAgentTabView } from "../../conversation/agentTabView";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { joinAbs } from "../../path";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import { openFileViewer } from "../../store/fileViewer";
import { formatQuote } from "../composerQuote";
import { loadFileIndex } from "../terminal/fileIndex";
import { filesExist, openPrinted } from "../terminal/pathLinkProvider";
import { ConversationView } from "./ConversationView";
import type { ConversationActions } from "./conversationScope";

interface TabConversationProps {
  paneId: string;
  terminalId: string;
  historyKey: string;
  projectName: string;
  cwd: string;
  /** The SSH project's folder, whose host the agent's paths are on. */
  sshRoot: string;
  session: AgentSessionRef;
  status: PaneAgentStatus | null;
  visible: boolean;
  /** The focused pane's conversation takes ⌘+ / ⌘− from the hidden terminal. */
  focused: boolean;
  onReviewChanges: (paneId: string) => void;
  /** The tab's label, which a fork into a copy names the copy after. */
  label: string;
  canFork: boolean;
  canForkCopy: boolean;
  onFork: (paneId: string, terminalId: string) => void;
  onForkCopy: (paneId: string, terminalId: string, label: string) => void;
}

const showTerminal = () => setAgentTabView("terminal");

// A tab's Conversation view, wired to the pane it's in: files open in the
// viewer, paths the agent wrote open as they would from the terminal, quotes
// and prompts to send again go to this tab's composer, and a fork continues
// this tab's session.
export function TabConversation({
  paneId,
  terminalId,
  historyKey,
  projectName,
  cwd,
  sshRoot,
  session,
  status,
  visible,
  focused,
  onReviewChanges,
  label,
  canFork,
  canForkCopy,
  onFork,
  onForkCopy,
}: TabConversationProps) {
  // Read when used, so a pane drawn again with new callbacks or a retitled tab
  // doesn't draw every answer again.
  const latest = useRef({ paneId, label, onReviewChanges, onFork, onForkCopy });
  latest.current = { paneId, label, onReviewChanges, onFork, onForkCopy };
  const actions = useMemo<ConversationActions>(() => {
    const toComposer = (text: string) => {
      if (!insertComposerText(terminalId, historyKey, text, true)) useComposerStore.getState().setOpen(true);
    };
    return {
      openFile: (path) => openFileViewer({ absPath: joinAbs(cwd, path), line: 0, col: 0, projectRoot: cwd }),
      openPath: (path) => void openPrinted(path, cwd, sshRoot),
      isFile: async ({ raw, bare }) =>
        bare
          ? ((await loadFileIndex(cwd))?.byName.has(raw) ?? false)
          : (await filesExist([raw], cwd, sshRoot))[0],
      reviewChanges: () => latest.current.onReviewChanges(latest.current.paneId),
      quote: (text) => toComposer(formatQuote(text)),
      edit: toComposer,
      fork: canFork ? () => latest.current.onFork(latest.current.paneId, terminalId) : undefined,
      forkCopy: canForkCopy
        ? () => latest.current.onForkCopy(latest.current.paneId, terminalId, latest.current.label)
        : undefined,
    };
  }, [terminalId, historyKey, cwd, sshRoot, canFork, canForkCopy]);

  return (
    <ConversationView
      key={`${session.provider}:${session.sessionId}`}
      terminalId={terminalId}
      seenKey={historyKey}
      projectName={projectName}
      session={session}
      status={status}
      active={visible}
      focused={focused}
      actions={actions}
      onShowTerminal={showTerminal}
    />
  );
}
