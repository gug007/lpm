import { AGENT_STATE_LABEL, type AgentState } from "../../agentStatus";
import { AgentStateIcon } from "../AgentStateIcon";

// The sidebar's mark for what a tab's agent wants from you, at a tab's size.
// Spoken with the name beside it.
export function TabStateMark({ state }: { state: Extract<AgentState, "needs-you" | "error" | "done"> }) {
  return (
    <span
      role="img"
      aria-label={AGENT_STATE_LABEL[state]}
      className="flex shrink-0 items-center [&>span]:h-3 [&>span]:w-3 [&_svg]:h-3 [&_svg]:w-3"
    >
      <AgentStateIcon state={state} />
    </span>
  );
}
