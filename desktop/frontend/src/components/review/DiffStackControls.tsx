import { SegmentedControl } from "../ui/SegmentedControl";
import { LAYOUT_OPTIONS, NARROW_LAYOUT_OPTIONS } from "./diffSplit";
import { WrapToggle } from "./WrapToggle";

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
      <WrapToggle on={wordWrap} onChange={onWordWrap} />
    </>
  );
}
