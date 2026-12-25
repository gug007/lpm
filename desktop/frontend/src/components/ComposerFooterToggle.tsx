import { chordLabel } from "../keys";
import { useComposerUnsent } from "../hooks/useComposerUnsent";
import { useComposerStore } from "../store/composer";
import { MessageIcon } from "./icons";

const TOGGLE_INPUT = chordLabel({ key: "i", meta: true });

// Shown in the footer while the message input is closed, and only when ⌘I
// would open one: the focused pane's active tab is a terminal. It says so when
// that input holds a prompt that was never sent.
export function ComposerFooterToggle({ projectName }: { projectName: string }) {
  const open = useComposerStore((s) => s.open);
  const target = useComposerStore((s) => s.active[projectName] ?? null);
  const unsent = useComposerUnsent(open ? null : target);
  if (open || !target) return null;
  return (
    <button
      type="button"
      onClick={() => useComposerStore.getState().setOpen(true)}
      title={`Show input (${TOGGLE_INPUT})`}
      aria-label={unsent ? "Unsent prompt, show message input" : "Show message input"}
      className={`flex h-[26px] shrink-0 items-center justify-center gap-1.5 rounded-md border ${
        unsent ? "px-2 text-[11px] font-medium" : "w-[26px]"
      }  border-[var(--composer-border)] bg-[var(--composer-surface)] text-[var(--composer-fg-secondary)] transition-all duration-100 hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] active:scale-[0.97]`}
    >
      <MessageIcon />
      {unsent && (
        <>
          Unsent prompt
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--accent-blue)]" />
        </>
      )}
    </button>
  );
}
