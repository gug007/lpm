import { PeerAgentMissed, PeerAgentMissedClose } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { useKeptNotices, type KeptNotices } from "../notifications/useKeptNotices";
import { missedRequestWords, type MissedAgentRequest } from "../peer/agentFilesWords";
import { revealTerminal } from "../revealTerminal";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

const MISSED: KeptNotices<MissedAgentRequest> = {
  event: "agent-request-missed",
  list: () => PeerAgentMissed(),
  idOf: (missed) => `agent-request-missed-${missed.id}`,
  show: (missed, kept) => {
    const { pane, project } = missed;
    const name = project && displayNameForProjectName(project, useAppStore.getState().projects);
    const { title, description } = missedRequestWords(missed, name);
    toast.warning(title, {
      ...kept,
      description,
      action: pane ? { label: "Show tab", onClick: () => void revealTerminal(project, pane) } : undefined,
    });
  },
  close: (missed) => PeerAgentMissedClose(missed.id),
};

// A request to copy files or run a command elsewhere goes when its time runs
// out. This stays in its place until the person closes it (agentmissed.rs keeps
// the list).
export function AgentMissedNotices() {
  useKeptNotices(MISSED);
  return null;
}
