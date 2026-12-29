import { useMemo, useRef } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";
import type { AgentSessionRef } from "../../agentSession";
import { providerMeta, statusProvider } from "../../agentStatus";
import { setAgentTabView } from "../../conversation/agentTabView";
import { UNREAD, useAskedSteps } from "../../hooks/useAskedSteps";
import { useSshRoot } from "../../hooks/useSshRoot";
import { useTabChat } from "../../hooks/useTabChat";
import { isPeerName } from "../../peer/markers";
import type { SidebarAgentRow } from "../../sidebarAgents";
import { ConversationAsk } from "../conversation/ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "../conversation/conversationScope";
import { terminalChatActions } from "../conversation/terminalChatActions";
import { AskInFullActions } from "./AskInFullActions";
import { AskInFullOnceRead } from "./AskInFullOnceRead";
import { AskInFullPanel } from "./AskInFullPanel";
import { AskInFullPeer } from "./AskInFullPeer";

export interface AskInFullProps {
  projectName: string;
  agent: Pick<SidebarAgentRow, "key" | "terminalId" | "title" | "since">;
  /** The sidebar card the question is from; null while it's only about to open,
   *  and what it shows is read ahead. */
  card: HTMLElement | null;
  dialog: AgentDialog;
  waiting: boolean;
  stuck: boolean;
  /** Answers on the paired computer the agent runs on; one here is answered on its screen. */
  onPick: (option: AgentDialogOption) => void;
  onWrite?: (option: AgentDialogOption, text: string) => void;
  onTab?: (to: number) => void;
  onOpen: () => void;
  onClose: () => void;
}

/** A sidebar question as its agent's chat shows it, beside its card and over
 *  the tab on screen: the whole command or diff it asks about, every choice
 *  with what it means, and the keys that answer it. */
export function AskInFull({
  projectName,
  agent,
  card,
  dialog,
  waiting,
  stuck,
  onPick,
  onWrite,
  onTab,
  onOpen,
  onClose,
}: AskInFullProps) {
  const terminalId = agent.terminalId ?? "";
  const { project, target, session } = useTabChat(projectName, agent);
  const asked = useAskedSteps(projectName, session, card === null);
  const sshRoot = useSshRoot(projectName);
  const scroller = useRef<HTMLElement>(null);
  const openTab = useRef(onOpen);
  openTab.current = onOpen;
  const cwd = project?.root ?? "";
  const historyKey = target?.historyKey ?? terminalId;
  const scope = useMemo<ConversationScope>(
    () => ({
      ...terminalChatActions({
        terminalId,
        historyKey,
        projectName,
        cwd,
        sshRoot,
        label: () => agent.title,
        session: () => session ?? UNREAD,
        agentAway: () => false,
      }),
      reviewChanges: () => openTab.current(),
      showTerminal: () => openTab.current(),
      projectName,
      session: session ?? UNREAD,
      terminalId,
      scroller,
      drafts: new Map(),
    }),
    [terminalId, historyKey, projectName, cwd, sshRoot, agent.title, session],
  );

  const open = () => {
    if (session) setAgentTabView("conversation");
    onClose();
    onOpen();
  };
  const name = providerMeta(statusProvider(agent.key)).short;
  const actions = <AskInFullActions chat={session !== null} onOpen={open} onClose={onClose} />;

  return (
    <ConversationScopeContext.Provider value={scope}>
      <AskInFullOnceRead open={card !== null} asked={asked} dialog={dialog}>
        {card && (
          <AskInFullPanel card={card} onClose={onClose}>
            {isPeerName(projectName) ? (
              <AskInFullPeer
                terminalId={terminalId}
                agent={name}
                since={agent.since}
                steps={asked.steps}
                dialog={dialog}
                waiting={waiting}
                stuck={stuck}
                actions={actions}
                onPick={onPick}
                onWrite={onWrite}
                onTab={onTab}
                onClose={onClose}
              />
            ) : (
              <ConversationAsk
                terminalId={terminalId}
                agent={name}
                since={agent.since}
                steps={asked.steps}
                late
                apart={{
                  seen: dialog,
                  actions,
                  onClose,
                  onAnswered: (option) => {
                    onClose();
                    if (option.typed && !option.input) onOpen();
                  },
                }}
                onShowTerminal={onOpen}
              />
            )}
          </AskInFullPanel>
        )}
      </AskInFullOnceRead>
    </ConversationScopeContext.Provider>
  );
}
