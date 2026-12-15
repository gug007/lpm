import { canOpenPr } from "../../boardLanes";
import { forgeWords, useGitHost } from "../../gitForge";
import type { BoardDrag } from "../../hooks/useBoardDrag";
import { useOriginStatus } from "../../store/originStatus";

interface BoardDropSlotProps {
  drag: BoardDrag;
  over: boolean;
}

/** Atop the lane that takes what's being dragged: what letting go there does. */
export function BoardDropSlot({ drag, over }: BoardDropSlotProps) {
  const root = drag.kind === "card" ? drag.card.project.root : "";
  const host = useGitHost(root, root !== "");
  const opensPr = useOriginStatus((s) => canOpenPr(s.entries[root]?.status));
  const ships = opensPr ? `Drop to commit and open a ${forgeWords(host?.kind).noun}` : "Drop to commit";
  return (
    <div
      className={`flex min-h-16 items-center justify-center rounded-xl border border-dashed px-3 py-2 text-center text-[12px] leading-snug transition-colors ${
        over
          ? "border-[var(--accent-blue)] bg-[var(--accent-blue)]/10 text-[var(--text-primary)]"
          : "border-[var(--text-muted)] text-[var(--text-muted)]"
      }`}
    >
      {drag.kind === "todo" ? "Drop to run it in its own copy" : ships}
    </div>
  );
}
