import type { MouseEvent, Ref } from "react";
import { ChevronsRightLeft } from "lucide-react";
import { CARD_BUTTON_CLASS } from "./boardCardClass";

interface BoardLaneFoldProps {
  label: string;
  onFold: (e: MouseEvent) => void;
  /** Shares the heading with another button, so a narrow lane shows its icon alone. */
  small?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** On a lane's heading: shrinks the lane to a strip. */
export function BoardLaneFold({ label, onFold, small = false, ref }: BoardLaneFoldProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onFold}
      aria-label={`Fold ${label}`}
      title="Fold this column to make room for the others"
      className={`-my-0.5 flex h-5 shrink-0 items-center gap-1 px-1.5 text-[11px] font-normal text-[var(--text-muted)] ${CARD_BUTTON_CLASS}`}
    >
      <ChevronsRightLeft size={11} aria-hidden="true" />
      <span className={small ? "hidden @min-[11.75rem]/lane:inline" : undefined}>Fold</span>
    </button>
  );
}
