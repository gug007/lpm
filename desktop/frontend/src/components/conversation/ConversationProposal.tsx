import { proposalState } from "../../conversation/proposal";
import type { ToolItem } from "../../conversation/types";
import { ConversationProposalCard } from "./ConversationProposalCard";
import { ConversationProposalFold } from "./ConversationProposalFold";
import { useConversationState } from "./conversationScope";

// A plan the agent put up for approval: the document it is while it waits on
// the reader, and one line once it's answered.
export function ConversationProposal({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const plan = item.plan ?? "";
  const state = proposalState(item, live);
  if (state === "waiting") return <ConversationProposalCard id={item.id} plan={plan} />;
  return <ConversationProposalFold id={item.id} plan={plan} state={state} />;
}
