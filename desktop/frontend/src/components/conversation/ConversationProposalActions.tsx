import { useState } from "react";
import { Copy, Maximize2 } from "lucide-react";
import type { ProposalState } from "../../conversation/proposal";
import { copyToClipboard } from "../../copyToClipboard";
import { ConversationProposalDocument } from "./ConversationProposalDocument";

const ACTION =
  "flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// A proposed plan copied, or opened whole on a page of its own.
export function ConversationProposalActions({ plan, state }: { plan: string; state: ProposalState }) {
  const [document, setDocument] = useState(false);
  return (
    <>
      <button type="button" aria-label="Copy plan" title="Copy" onClick={() => void copyToClipboard(plan)} className={ACTION}>
        <Copy size={13} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Open plan" title="Open as document" onClick={() => setDocument(true)} className={ACTION}>
        <Maximize2 size={13} aria-hidden="true" />
      </button>
      {document && <ConversationProposalDocument plan={plan} state={state} onClose={() => setDocument(false)} />}
    </>
  );
}
