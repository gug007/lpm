import { useEffect, useMemo, useRef } from "react";
import type { AgentSessionRef } from "../../agentSession";
import type { AgentSessionSummary } from "../../agentSessions";
import type { ForkMark } from "../../conversation/forkMarks";
import { setAgentTabView } from "../../conversation/agentTabView";
import { heldFromAgent } from "../../conversation/heldFromAgent";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import type { AICLI } from "../../types";
import { formatQuote } from "../composerQuote";
import { learnChatShell } from "../terminal/learnShellPrompt";
import { ConversationView } from "./ConversationView";
import type { ConversationActions, RecentChats } from "./conversationScope";
import { terminalChatActions } from "./terminalChatActions";

interface TabConversationProps {
  paneId: string;
  terminalId: string;
  historyKey: string;
  projectName: string;
  cwd: string;
  /** The SSH project's folder, whose host the agent's paths are on. */
  sshRoot: string;
  session: AgentSessionRef;
  /** What brings the tab's agent back: its resume command, else the one it opened with. */
  launchCmd: string | undefined;
  startCmd: string | undefined;
  /** A Claude fork that saved nothing yet: the session it branched from. */
  forkedFrom?: string;
  status: PaneAgentStatus | null;
  visible: boolean;
  /** The focused pane's conversation takes ⌘+ / ⌘− from the hidden terminal. */
  focused: boolean;
  onReviewChanges: (paneId: string) => void;
  /** The tab's label, which a fork into a copy names the copy after. */
  label: string;
  canFork: boolean;
  canForkCopy: boolean;
  onFork: (paneId: string, terminalId: string, at?: string, draft?: string) => void;
  onForkCopy: (paneId: string, terminalId: string, label: string, at?: string) => void;
  /** Moves a Claude tab to another account; absent where that isn't possible. */
  onSwitchAccount?: (terminalId: string, account: string, label: string) => void;
  /** Hands the conversation to another agent; absent where that isn't possible. */
  onContinueIn?: (terminalId: string, agent: AICLI) => void;
  /** The project's name as shown, which a search across its conversations is named for. */
  projectLabel: string;
  /** Opens another of the project's conversations, at the words it was found by. */
  onOpenChat?: (session: AgentSessionSummary, query: string, item?: string) => void;
  /** Where this chat and its forks part. */
  forks?: ForkMark[];
  /** The project's past conversations, for a chat with nothing in it yet. */
  recent?: RecentChats;
}

const showTerminal = () => setAgentTabView("terminal");

// A tab's Conversation view, wired to the pane it's in: files open in the
// viewer, paths the agent wrote open as they would from the terminal, quotes
// go to this tab's composer, a prompt to send again opens in that composer in
// its place, and a fork continues this tab's session.
export function TabConversation({
  paneId,
  terminalId,
  historyKey,
  projectName,
  cwd,
  sshRoot,
  session,
  launchCmd,
  startCmd,
  forkedFrom,
  status,
  visible,
  focused,
  onReviewChanges,
  label,
  canFork,
  canForkCopy,
  onFork,
  onForkCopy,
  onSwitchAccount,
  onContinueIn,
  projectLabel,
  onOpenChat,
  forks,
  recent,
}: TabConversationProps) {
  // Read when used, so a pane drawn again with new callbacks or a retitled tab
  // doesn't draw every answer again.
  const latest = useRef({ paneId, label, onReviewChanges, onFork, onForkCopy, onSwitchAccount, onContinueIn, onOpenChat, session, status, launchCmd, startCmd });
  latest.current = { paneId, label, onReviewChanges, onFork, onForkCopy, onSwitchAccount, onContinueIn, onOpenChat, session, status, launchCmd, startCmd };
  useEffect(() => void learnChatShell(terminalId), [terminalId]);
  const canOpenChats = !!onOpenChat;
  const canHandOver = !!onContinueIn;
  const movable = !!onSwitchAccount && session.provider === "claude";
  // Only Claude's conversation can be cut at a message; a Codex fork takes it whole.
  const forksAt = canFork && session.provider === "claude";
  const actions = useMemo<ConversationActions>(() => {
    return {
      ...terminalChatActions({
        terminalId,
        historyKey,
        projectName,
        cwd,
        sshRoot,
        label: () => latest.current.label,
        session: () => latest.current.session,
        agentAway: () => {
          const { session, launchCmd, startCmd } = latest.current;
          return heldFromAgent({ projectName, terminalId, provider: session.provider, launchCmd, startCmd });
        },
      }),
      reviewChanges: () => latest.current.onReviewChanges(latest.current.paneId),
      showTerminal,
      fork: forksAt ? (at) => latest.current.onFork(latest.current.paneId, terminalId, at) : undefined,
      forkCopy:
        forksAt && canForkCopy
          ? (at) => latest.current.onForkCopy(latest.current.paneId, terminalId, latest.current.label, at)
          : undefined,
      askAside: canFork
        ? (at, text) => {
            useComposerStore.getState().setOpen(true);
            latest.current.onFork(latest.current.paneId, terminalId, forksAt ? at : undefined, formatQuote(text));
          }
        : undefined,
      accounts: movable
        ? { terminalId, move: (account, name) => latest.current.onSwitchAccount?.(terminalId, account, name) }
        : undefined,
      continueIn: canHandOver ? (agent) => latest.current.onContinueIn?.(terminalId, agent) : undefined,
      chats: canOpenChats
        ? { label: projectLabel, open: (...picked) => latest.current.onOpenChat?.(...picked) }
        : undefined,
      openTab: (id) => useAppStore.getState().focusProjectTerminal(projectName, id),
      recent,
    };
  }, [terminalId, historyKey, projectName, cwd, sshRoot, canFork, forksAt, canForkCopy, movable, canHandOver, canOpenChats, projectLabel, recent]);

  const { provider, sessionId } = session;
  const shown = useMemo(() => ({ provider, sessionId, forkedFrom }), [provider, sessionId, forkedFrom]);

  return (
    <ConversationView
      key={`${provider}:${sessionId}`}
      terminalId={terminalId}
      seenKey={historyKey}
      projectName={projectName}
      session={shown}
      status={status}
      active={visible}
      focused={focused}
      actions={actions}
      onShowTerminal={showTerminal}
      forks={forks}
    />
  );
}
