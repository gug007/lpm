import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { copyToClipboard } from "../../copyToClipboard";
import { useAnchoredPosition } from "../../hooks/useAnchoredPosition";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { ComposerChipDetails } from "../ComposerChipDetails";
import type { ChipSpec } from "../composerChips";
import { BTN_SECONDARY_SM } from "../ui/buttons";

interface ConversationPromptChipCardProps {
  text: string;
  spec: ChipSpec;
  anchor: DOMRect;
  /** The chip it opened from, whose own click closes it. */
  trigger: RefObject<HTMLElement | null>;
  onClose: () => void;
}

const PRE =
  "max-h-[240px] select-text overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--bg-primary)] px-2 py-1.5 font-mono text-[11px] leading-4 text-[var(--text-secondary)]";

// What a chip in a sent prompt stood for: the card the composer opens, to read
// rather than change.
export function ConversationPromptChipCard({ text, spec, anchor, trigger, onClose }: ConversationPromptChipCardProps) {
  const ref = useOutsideClick<HTMLDivElement>((e) => {
    if (!trigger.current?.contains(e.target as Node)) onClose();
  });
  const { style } = useAnchoredPosition(ref, anchor);
  useDismissOnEscape(true, onClose);
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={spec.label}
      style={style}
      className="fixed z-[9999] flex w-[360px] flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.22)]"
    >
      <ComposerChipDetails text={text} spec={spec} full={spec.kind !== "diff"} />
      {spec.kind === "paste" && <pre className={PRE}>{text}</pre>}
      <div className="flex justify-end">
        <button type="button" className={BTN_SECONDARY_SM} onClick={() => void copyToClipboard(text)}>
          Copy what was sent
        </button>
      </div>
    </div>,
    document.body,
  );
}
