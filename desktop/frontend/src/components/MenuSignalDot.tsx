import type { MenuSignal } from "../sidebarNav";

const TONE: Record<MenuSignal, string> = {
  "needs-you": "bg-[var(--accent-amber)]",
  new: "bg-[var(--accent-blue)]",
  running: "animate-pulse bg-[var(--accent-cyan)]",
};

// Sits in the ⋯ glyph's empty top-right corner, so it covers no stroke and
// takes no width from the More label beside it.
export function MenuSignalDot({ signal }: { signal: MenuSignal }) {
  return (
    <span
      aria-hidden
      data-signal={signal}
      className={`absolute -right-1 -top-1 h-[7px] w-[7px] rounded-full ${TONE[signal]}`}
    />
  );
}
