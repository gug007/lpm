import { CARD_ROW, keepFocus } from "./cardRow";

const BUTTON = `px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] ${CARD_ROW}`;

// The last row of a footer card: on to another tip, or no more of them.
export function FooterCardTips({ onNext, onHide }: { onNext: () => void; onHide: () => void }) {
  return (
    <span className="-my-0.5 flex justify-between">
      <span data-keeps-card="" className="flex">
        <button type="button" onMouseDown={keepFocus} onClick={onNext} className={BUTTON}>
          Next tip
        </button>
      </span>
      <button type="button" onMouseDown={keepFocus} onClick={onHide} className={BUTTON}>
        Hide tips
      </button>
    </span>
  );
}
