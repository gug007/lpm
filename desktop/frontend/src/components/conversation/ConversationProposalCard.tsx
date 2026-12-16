import { FileText } from "lucide-react";
import { proposalHeld, PROPOSAL_LABEL } from "../../conversation/proposal";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationProposalActions } from "./ConversationProposalActions";
import { LINK_BUTTON, SURFACE } from "./conversationScope";
import { useKept } from "./useKept";

// A plan waiting on the reader: its start, the rest on asking, and the whole of
// it on a page of its own.
export function ConversationProposalCard({ id, plan }: { id: string; plan: string }) {
  const held = proposalHeld(plan);
  const [shown, setShown] = useKept(`proposal:${id}`);
  return (
    <section aria-label="Proposed plan" className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE}`}>
      <div className="flex items-center gap-2 text-[13px]">
        <FileText size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="font-semibold text-[var(--text-primary)]">Proposed plan</span>
        <span className="min-w-0 flex-1 truncate text-[var(--accent-amber-text)]">{PROPOSAL_LABEL.waiting}</span>
        <ConversationProposalActions plan={plan} state="waiting" />
      </div>
      <div
        className={held && !shown ? "max-h-[9rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_65%,transparent)]" : undefined}
      >
        <ConversationMarkdown text={plan} />
      </div>
      {held && (
        <button type="button" onClick={() => setShown(!shown)} className={`self-start ${LINK_BUTTON}`}>
          {shown ? "Show less" : "Show all"}
        </button>
      )}
    </section>
  );
}
