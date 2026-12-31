import { useMemo, useRef } from "react";
import { ListOpenInTargets, RevealInFinder } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { useGlobalTerminalStatus } from "../../hooks/useGlobalTerminalStatus";
import { launchOpenInTarget, primaryOpenInTarget, projectOpenInTargets } from "../../hooks/useOpenInTargets";
import { paneAgentStatus } from "../../hooks/usePaneStatus";
import type { LiveSupportChat } from "../../support/supportChatStore";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { ConversationView } from "../conversation/ConversationView";
import type { ConversationActions } from "../conversation/conversationScope";
import { supportOwnWords } from "../../support/supportOwnWords";
import { terminalChatActions } from "../conversation/terminalChatActions";

// The whole checkout in the user's editor, where every change can be read; the
// folder itself when no editor is set up.
async function reviewInEditor(cwd: string) {
  try {
    const target = primaryOpenInTarget(projectOpenInTargets(await ListOpenInTargets(), cwd, {}));
    if (target) return void (await launchOpenInTarget(target, cwd));
  } catch {
    // Falls through to the folder.
  }
  void RevealInFinder(cwd).catch(() => {});
}

// The support agent's chat, drawn over its terminal as the Agents tab draws a
// tab's, with files opening over the support window.
export function SupportConversation({
  chat,
  session,
  historyKey,
  label,
  shown,
  onShowTerminal,
}: {
  chat: LiveSupportChat;
  session: AgentSessionRef;
  historyKey: string;
  label: string;
  shown: boolean;
  onShowTerminal: () => void;
}) {
  const { terminalId, cwd, report, images, attachments } = chat;
  const status = paneAgentStatus(useGlobalTerminalStatus(), terminalId);
  const latest = useRef({ label, session });
  latest.current = { label, session };
  const actions = useMemo<ConversationActions>(
    () => ({
      ...terminalChatActions({
        terminalId,
        historyKey,
        projectName: GLOBAL_TERMINALS_KEY,
        cwd,
        sshRoot: "",
        overDialog: true,
        label: () => latest.current.label,
        session: () => latest.current.session,
        agentAway: () => false,
      }),
      reviewChanges: () => void reviewInEditor(cwd),
      showTerminal: onShowTerminal,
      own: supportOwnWords({ report, images, attachments }),
    }),
    [terminalId, historyKey, cwd, onShowTerminal, report, images, attachments],
  );

  return (
    <ConversationView
      terminalId={terminalId}
      seenKey={historyKey}
      projectName={GLOBAL_TERMINALS_KEY}
      session={session}
      status={status}
      active={shown}
      focused={shown}
      actions={actions}
      onShowTerminal={onShowTerminal}
    />
  );
}
