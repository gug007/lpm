import { ScrollFadeEdges } from "../ui/ScrollFadeEdges";
import { TabOverflowChip } from "./TabOverflowChip";
import { usePaneStripOverflow, type PaneStripOverflowOptions } from "./usePaneStripOverflow";

// What covers the ends of a pane's tab strip: the fades, and the chips that list
// the tabs past them. Apart from the pane, which scrolling the strip would
// otherwise render over and over.
export function PaneStripEdges(options: PaneStripOverflowOptions) {
  const { left, right, inset, select } = usePaneStripOverflow(options);
  return (
    <>
      <ScrollFadeEdges
        canScrollLeft={options.edges.left}
        canScrollRight={options.edges.right}
        from="from-[var(--terminal-header)]"
        leftInset={inset}
      />
      {left.length > 0 && <TabOverflowChip side="left" entries={left} inset={inset} onSelect={select} />}
      {right.length > 0 && <TabOverflowChip side="right" entries={right} onSelect={select} />}
    </>
  );
}
