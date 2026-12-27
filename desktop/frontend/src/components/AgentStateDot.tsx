import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { ShimmerIcon } from "./ShimmerIcon";

// The dot carries the same animation as the text (AGENT_STATE_TONE) but cannot
// share the class: the text span paints its gradient through
// `-webkit-text-fill-color: transparent`, which a nested dot would inherit, so
// the dot sits outside it and cycles the palette as a working tab's icon does.
const DOT: Record<PaneAgentStatus["state"], string> = {
  working: "",
  "needs-you": "sidebar-waiting bg-current",
  error: "bg-[var(--accent-red)]",
  done: "bg-[var(--accent-blue)]",
};

/** The light before an agent's state. A `muted` one keeps its place and drops
 *  the color, for a finish the user has already seen. */
export function AgentStateDot({ status, muted = false }: { status: PaneAgentStatus; muted?: boolean }) {
  if (!status.pause && status.state === "working") {
    return (
      <ShimmerIcon className="shrink-0">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      </ShimmerIcon>
    );
  }
  const tone = muted ? "bg-[var(--text-muted)]" : status.pause ? "bg-[var(--accent-violet)]" : DOT[status.state];
  return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone}`} />;
}
