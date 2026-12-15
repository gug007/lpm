import { WrapText } from "lucide-react";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Tooltip } from "../ui/Tooltip";
import { LAYOUT_OPTIONS, NARROW_LAYOUT_OPTIONS } from "./diffSplit";

interface DiffStackControlsProps {
  sideBySide: boolean;
  // False while the stack is too narrow for Split (it renders inline then).
  canSplit: boolean;
  onSideBySide: (sideBySide: boolean) => void;
  wordWrap: boolean;
  onWordWrap: (wordWrap: boolean) => void;
}

export function DiffStackControls({ sideBySide, canSplit, onSideBySide, wordWrap, onWordWrap }: DiffStackControlsProps) {
  return (
    <>
      <SegmentedControl
        value={sideBySide && canSplit ? "split" : "unified"}
        options={canSplit ? LAYOUT_OPTIONS : NARROW_LAYOUT_OPTIONS}
        onChange={(layout) => onSideBySide(layout === "split")}
        variant="subtle"
        ariaLabel="Diff layout"
      />
      <Tooltip content="Wrap long lines" side="bottom">
        <button
          type="button"
          onClick={() => onWordWrap(!wordWrap)}
          aria-pressed={wordWrap}
          className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors hover:text-[var(--text-primary)] ${
            wordWrap
              ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <WrapText size={13} strokeWidth={1.9} />
          Wrap
        </button>
      </Tooltip>
    </>
  );
}
