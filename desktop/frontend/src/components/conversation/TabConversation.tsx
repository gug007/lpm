import { useMemo } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { setAgentTabView } from "../../conversation/agentTabView";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { joinAbs } from "../../path";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import { openFileViewer } from "../../store/fileViewer";
import { formatQuote } from "../composerQuote";
import { ConversationView } from "./ConversationView";
import type { ConversationActions } from "./conversationScope";

interface TabConversationProps {
  paneId: string;
  terminalId: string;
  historyKey: string;
  projectName: string;
  cwd: string;
  session: AgentSessionRef;
  status: PaneAgentStatus | null;
  visible: boolean;
  onReviewChanges: (paneId: string) => void;
}

const showTerminal = () => setAgentTabView("terminal");

// A tab's Conversation view, wired to the pane it's in: files open in the
// viewer, and quotes and prompts to send again go to this tab's composer.
export function TabConversation({
  paneId,
  terminalId,
  historyKey,
  projectName,
  cwd,
  session,
  status,
  visible,
  onReviewChanges,
}: TabConversationProps) {
  const actions = useMemo<ConversationActions>(() => {
    const toComposer = (text: string) => {
      if (!insertComposerText(terminalId, historyKey, text, true)) useComposerStore.getState().setOpen(true);
    };
    return {
      openFile: (path) => openFileViewer({ absPath: joinAbs(cwd, path), line: 0, col: 0, projectRoot: cwd }),
      reviewChanges: () => onReviewChanges(paneId),
      quote: (text) => toComposer(formatQuote(text)),
      edit: toComposer,
    };
  }, [terminalId, historyKey, cwd, paneId, onReviewChanges]);

  return (
    <ConversationView
      key={`${session.provider}:${session.sessionId}`}
      terminalId={terminalId}
      seenKey={historyKey}
      projectName={projectName}
      session={session}
      status={status}
      active={visible}
      actions={actions}
      onShowTerminal={showTerminal}
    />
  );
}
