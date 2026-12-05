import type { ToolItem } from "./types";

export type ProposalState = "waiting" | "approved" | "declined";

// Where a plan put up for approval stands: waiting on the reader while the
// agent's turn is still on, approved once the agent went ahead with it, and
// otherwise turned down or left behind.
export function proposalState(item: ToolItem, live: boolean): ProposalState {
  if (item.state === "done") return "approved";
  return item.state === "running" && live ? "waiting" : "declined";
}

export const PROPOSAL_LABEL: Record<ProposalState, string> = {
  waiting: "Waiting for your approval",
  approved: "Approved",
  declined: "Not approved",
};

/** Plans longer than this many lines show their start, and open whole on asking. */
export const PROPOSAL_HELD_LINES = 6;

export const proposalHeld = (plan: string) => plan.split("\n").length > PROPOSAL_HELD_LINES;
