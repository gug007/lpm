import { plainText } from "./plainText";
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

const ONLY_PLAN = /^(?:proposed |implementation )?plan:?$/i;
const PLAN_LEAD = /^(?:proposed |implementation )?plan\s*[:–—-]\s*/i;

/** A plan in a line, once it's been answered: what it's called, and how many
 *  steps it lists when its steps are one numbered list. */
export function proposalGist(plan: string): { title: string; steps: number } {
  let title = "";
  let steps = 0;
  let counted = true;
  let fenced = false;
  for (const line of plan.split("\n")) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (!title) {
      const words = plainText(line);
      if (/[\p{L}\p{N}]/u.test(words) && !ONLY_PLAN.test(words)) title = words.replace(PLAN_LEAD, "");
    }
    const number = line.match(/^(\d+)[.)]\s+\S/)?.[1];
    if (number === undefined) continue;
    steps += 1;
    if (Number(number) !== steps) counted = false;
  }
  return { title, steps: counted && steps > 1 ? steps : 0 };
}
