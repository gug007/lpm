import { useCallback, useMemo, useState } from "react";
import { agentLabel } from "../../aiLimit";
import { useTerminalFontSize } from "../../hooks/useTerminalFontSize";
import { derivePaneStatus, paneAgentStatus } from "../../hooks/usePaneStatus";
import { useGlobalAgentStatus } from "../../store/globalAgentStatus";
import { toast } from "../../notifications/toast";
import { sendToTerminal } from "../../store/terminalTargets";
import { supportHistoryKey, useSupportChat, type LiveSupportChat } from "../../support/supportChatStore";
import { sendFixAsIssue } from "../../support/supportIssues";
import { useSupportHandoff } from "../../support/useSupportHandoff";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { InteractivePane } from "../InteractivePane";
import { noop } from "../project-detail/constants";
import { TerminalComposer } from "../TerminalComposer";
import { SupportConversation } from "./SupportConversation";
import { SupportFinish } from "./SupportFinish";
import { SupportFooter } from "./SupportFooter";
import { SupportHandoff } from "./SupportHandoff";
import { SupportSignedIn } from "./SupportSignedIn";

// The running support chat: the agent's terminal kept underneath, its chat over
// it as in the Agents tab, and the Agents tab's composer below. Until the agent
// has named its session, and whenever the user asks, the terminal shows instead.
export function SupportChat({ chat, shown, onEnd }: { chat: LiveSupportChat; shown: boolean; onEnd: () => Promise<void> }) {
  const { id, terminalId, cwd, cli, session } = chat;
  const { fontSize } = useTerminalFontSize();
  const [view, setView] = useState<"chat" | "terminal">("chat");
  const showTerminal = useCallback(() => setView("terminal"), []);
  // Only the agent's state, so a status refresh draws nothing here unless it changed.
  const state = useGlobalAgentStatus(
    (s) => paneAgentStatus(derivePaneStatus(s.entries, Date.now(), s.seen), terminalId)?.state ?? null,
  );
  const label = agentLabel(cli);
  const historyKey = supportHistoryKey(id);
  const terminals = useMemo(() => [{ id: terminalId, label, cli }], [terminalId, label, cli]);
  const showsChat = !!session && view === "chat";
  const handoff = useSupportHandoff(chat, state, shown);
  // Set aside until the fix changes again.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const stuck = handoff.fix && handoff.fix.patch !== dismissed ? handoff.fix : null;
  const { ready } = handoff;
  const as = ready?.login ? ` as @${ready.login}` : "";
  const askForPull = () => {
    const prompt = `I've signed in to GitHub${as} on this computer, so gh works now. Please open the pull request.`;
    if (sendToTerminal(GLOBAL_TERMINALS_KEY, terminalId, prompt)) handoff.dismissReady();
    else toast.error(`Couldn't reach ${label}. Ask it in the chat instead.`);
  };
  const card = stuck ? (
    <SupportHandoff
      fix={stuck}
      cwd={cwd}
      shown={shown}
      onSendIssue={() => void sendFixAsIssue(chat, stuck)}
      onCheck={() => void handoff.recheckGithub()}
      onDismiss={() => setDismissed(stuck.patch)}
    />
  ) : ready ? (
    <SupportSignedIn as={as} agent={label} onAsk={askForPull} onDismiss={handoff.dismissReady} />
  ) : chat.pull ? (
    <SupportFinish chat={chat} pull={chat.pull} agent={label} onEnd={onEnd} />
  ) : null;

  return (
    <>
      {session && view === "terminal" && (
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--border)] px-4 text-xs text-[var(--text-muted)]">
          <span>{label}'s terminal, in its copy of lpm</span>
          <button
            type="button"
            onClick={() => setView("chat")}
            className="rounded-md px-2 py-0.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Back to chat
          </button>
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col bg-[var(--terminal-bg)]">
        <InteractivePane
          key={terminalId}
          terminalId={terminalId}
          visible={shown}
          covered={showsChat}
          fontSize={fontSize}
          cwd={cwd}
          onExit={() =>
            useSupportChat.getState().update(id, {
              phase: "failed",
              error: `${label}'s terminal closed. Start a new chat to try again.`,
            })
          }
        />
        {showsChat && (
          <SupportConversation
            key={`${session.provider}:${session.sessionId}`}
            chat={chat}
            session={session}
            historyKey={historyKey}
            label={label}
            shown={shown}
            onShowTerminal={showTerminal}
          />
        )}
      </div>
      {card && <div className="mx-auto w-full max-w-[760px] shrink-0 px-8 py-3">{card}</div>}
      <TerminalComposer
        key={terminalId}
        terminalId={terminalId}
        historyKey={historyKey}
        projectName={GLOBAL_TERMINALS_KEY}
        shown={shown}
        focused={shown}
        targetLabel={label}
        agent={cli}
        agentStarted
        terminals={terminals}
        session={session ?? null}
        cwd={cwd}
        fontSize={fontSize}
        canFork={false}
        onFork={noop}
        canForkCopy={false}
        onForkCopy={noop}
        onSubmit={(input, now) => sendToTerminal(GLOBAL_TERMINALS_KEY, terminalId, input, now)}
        onFocusTerminal={showTerminal}
        inChat={showsChat}
        takesAnyDrop={shown}
        agentWaiting={state === "needs-you"}
        agentWorking={state === "working"}
        onDetachMemory={noop}
      />
      <div className="mx-auto w-full max-w-[760px] shrink-0 px-8 pb-2">
        <SupportFooter />
      </div>
    </>
  );
}
