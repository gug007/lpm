import { ReadingTabIcon } from "./ReadingTabIcon";

/** A project's light while the tab being read aloud is folded away under it.
 *  The bars are wider than the dot, so they hang over its box rather than
 *  move the name. */
export function SidebarReadingDot({ terminalId }: { terminalId: string }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0 items-center justify-center text-[var(--text-muted)]">
      <span className="absolute flex items-center">
        <ReadingTabIcon terminalId={terminalId} />
      </span>
    </span>
  );
}
