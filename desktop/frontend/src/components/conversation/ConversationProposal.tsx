import { useState } from "react";
import { Copy, FileText, Maximize2 } from "lucide-react";
import { proposalHeld, proposalState, PROPOSAL_LABEL } from "../../conversation/proposal";
import type { ToolItem } from "../../conversation/types";
import { copyToClipboard } from "../../copyToClipboard";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationProposalDocument } from "./ConversationProposalDocument";
import { LINK_BUTTON, SURFACE, useConversationState } from "./conversationScope";
import { useKept } from "./useKept";

const TONE = {
  waiting: "text-[var(--accent-amber-text)]",
  approved: "text-[var(--accent-green-text)]",
  declined: "text-[var(--text-muted)]",
} as const;

const ACTION =
  "flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// A plan the agent put up for approval, as the document it is: where it stands,
// its start, the rest on asking, and the whole of it on a page of its own.
export function ConversationProposal({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const plan = item.plan ?? "";
  const state = proposalState(item, live);
  const held = proposalHeld(plan);
  const [shown, setShown] = useKept(`proposal:${item.id}`);
  const [document, setDocument] = useState(false);
  return (
    <section aria-label="Proposed plan" className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE}`}>
      <div className="flex items-center gap-2 text-[13px]">
        <FileText size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="font-semibold text-[var(--text-primary)]">Proposed plan</span>
        <span className={`min-w-0 flex-1 truncate ${TONE[state]}`}>{PROPOSAL_LABEL[state]}</span>
        <button type="button" aria-label="Copy plan" title="Copy" onClick={() => void copyToClipboard(plan)} className={ACTION}>
          <Copy size={13} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Open plan" title="Open as document" onClick={() => setDocument(true)} className={ACTION}>
          <Maximize2 size={13} aria-hidden="true" />
        </button>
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
      {document && <ConversationProposalDocument plan={plan} state={state} onClose={() => setDocument(false)} />}
    </section>
  );
}
