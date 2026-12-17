import { useMemo, useRef } from "react";
import type { AgentSessionRef } from "../../agentSession";
import type { AgentSessionSummary } from "../../agentSessions";
import type { ForkMark } from "../../conversation/forkMarks";
import { setAgentTabView } from "../../conversation/agentTabView";
import { heldFromAgent } from "../../conversation/heldFromAgent";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { toast } from "../../notifications/toast";
import { useAppStore } from "../../store/app";
import { joinAbs, relTo } from "../../path";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import { openFileViewer } from "../../store/fileViewer";
import { sendToTerminal } from "../../store/terminalTargets";
import { formatQuote } from "../composerQuote";
import { loadFileIndex } from "../terminal/fileIndex";
import { filesExist, openPrinted } from "../terminal/pathLinkProvider";
import { ConversationView } from "./ConversationView";
import type { ConversationActions, RecentChats } from "./conversationScope";
import { TabPromptComposer, type PromptComposerTab } from "./TabPromptComposer";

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
  /** The project's name as shown, which a search across its conversations is named for. */
  projectLabel: string;
  /** Opens another of the project's conversations, at the words it was found by. */
  onOpenChat?: (session: AgentSessionSummary, query: string) => void;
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
  projectLabel,
  onOpenChat,
  forks,
  recent,
}: TabConversationProps) {
  // Read when used, so a pane drawn again with new callbacks or a retitled tab
  // doesn't draw every answer again.
  const latest = useRef({ paneId, label, onReviewChanges, onFork, onForkCopy, onSwitchAccount, onOpenChat, session, status, launchCmd });
  latest.current = { paneId, label, onReviewChanges, onFork, onForkCopy, onSwitchAccount, onOpenChat, session, status, launchCmd };
  const canOpenChats = !!onOpenChat;
  const movable = !!onSwitchAccount && session.provider === "claude";
  // Only Claude's conversation can be cut at a message; a Codex fork takes it whole.
  const forksAt = canFork && session.provider === "claude";
  const actions = useMemo<ConversationActions>(() => {
    const toComposer = (text: string, images?: Record<string, string>) => {
      if (!insertComposerText(terminalId, historyKey, text, true, images)) useComposerStore.getState().setOpen(true);
    };
    const agentAway = () => {
      const { session, launchCmd } = latest.current;
      return heldFromAgent({ projectName, terminalId, provider: session.provider, launchCmd });
    };
    const tab: PromptComposerTab = {
      terminalId,
      historyKey,
      projectName,
      cwd,
      label: () => latest.current.label,
      session: () => latest.current.session,
      agentAway,
    };
    return {
      openFile: (path) => openFileViewer({ absPath: joinAbs(cwd, path), line: 0, col: 0, projectRoot: cwd }),
      openDiff: (path) =>
        openFileViewer({ absPath: joinAbs(cwd, path), line: 0, col: 0, projectRoot: cwd, diff: true }),
      relative: (path) => relTo(path, cwd),
      resolve: (path) => joinAbs(cwd, path),
      openPath: (path) => void openPrinted(path, cwd, sshRoot),
      isFile: async ({ raw, bare }) =>
        bare
          ? ((await loadFileIndex(cwd))?.byName.has(raw) ?? false)
          : (await filesExist([raw], cwd, sshRoot))[0],
      reviewChanges: () => latest.current.onReviewChanges(latest.current.paneId),
      send: (input) => {
        if (agentAway()) return false;
        if (sendToTerminal(projectName, terminalId, input)) return true;
        toast.error("Couldn't send it. Try from the terminal.");
        return false;
      },
      showTerminal,
      quote: (text) => toComposer(formatQuote(text)),
      edit: toComposer,
      composer: (edit) => <TabPromptComposer edit={edit} tab={tab} />,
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
      origin: () => ({ projectName, terminalId, label: latest.current.label }),
      chats: canOpenChats
        ? { label: projectLabel, open: (session, query) => latest.current.onOpenChat?.(session, query) }
        : undefined,
      openTab: (id) => useAppStore.getState().focusProjectTerminal(projectName, id),
      recent,
    };
  }, [terminalId, historyKey, projectName, cwd, sshRoot, canFork, forksAt, canForkCopy, movable, canOpenChats, projectLabel, recent]);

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
