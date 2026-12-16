import { useMemo } from "react";
import { FileText } from "lucide-react";
import { proposalGist, PROPOSAL_LABEL, type ProposalState } from "../../conversation/proposal";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationProposalActions } from "./ConversationProposalActions";
import { SURFACE, useFold } from "./conversationScope";

// A plan the reader has answered, on a line that opens to the whole of it. Its
// fold is its own, so one read in full before approving still shuts.
export function ConversationProposalFold({ id, plan, state }: { id: string; plan: string; state: ProposalState }) {
  const [shown, toggle] = useFold(`answered:${id}`);
  const { title, steps } = useMemo(() => proposalGist(plan), [plan]);
  return (
    <section aria-label="Proposed plan" className={`overflow-hidden rounded-xl ${SURFACE}`}>
      <ConversationFoldRow open={shown} onToggle={toggle}>
        <FileText size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="shrink-0 font-semibold text-[var(--text-primary)]">Plan</span>
        <span className="flex min-w-0 flex-1 text-[var(--text-muted)]">
          <span className="truncate">{title}</span>
          {steps > 0 && <span className="shrink-0 whitespace-pre">{`${title ? " · " : ""}${steps} steps`}</span>}
        </span>
        <span className={`shrink-0 ${state === "approved" ? "text-[var(--accent-green-text)]" : "text-[var(--text-muted)]"}`}>
          {PROPOSAL_LABEL[state]}
        </span>
      </ConversationFoldRow>
      {shown && (
        <div className="px-3 pb-2.5 pt-1">
          <div className="float-right ml-2 flex gap-1">
            <ConversationProposalActions plan={plan} state={state} />
          </div>
          <ConversationMarkdown text={plan} />
        </div>
      )}
    </section>
  );
}
