import { useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { AccountProject } from "../accountProjects";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";
import { isImeComposing } from "../imeComposing";
import { plural } from "../projectArchive";
import { AccountProjectList } from "./AccountProjectList";
import { stepMenuFocus } from "./ui/menuArrowKeys";

const WIDTH = 288;

interface AccountProjectsMenuProps {
  account: string;
  projects: AccountProject[];
  onToggle: (project: string, on: boolean) => void;
}

/** How many projects always use an account, on its row in Settings: a button
 *  that opens every project of the computer, to tick the ones that do. */
export function AccountProjectsMenu({ account, projects, onToggle }: AccountProjectsMenuProps) {
  const [open, setOpen] = useState(false);
  const panel = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: WIDTH,
    align: "left",
    flip: true,
  });
  const count = projects.filter((p) => p.on).length;

  useDismissOnEscape(
    open,
    () => {
      setOpen(false);
      panel.triggerRef.current?.focus();
    },
    // A question a tick brings up is over the list, and Escape is the question's.
    () => document.querySelector("[data-modal-overlay]") !== null,
  );

  const onArrows = (e: KeyboardEvent<HTMLElement>) => {
    if (!open || e.defaultPrevented || (e.key !== "ArrowDown" && e.key !== "ArrowUp") || isImeComposing(e)) return;
    if (stepMenuFocus(panel.panelRef.current, e.key === "ArrowDown" ? 1 : -1)) e.preventDefault();
  };

  return (
    <>
      <button
        ref={panel.triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Projects that always use ${account}: ${count || "none"}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onArrows}
        className={`rounded-sm underline underline-offset-2 transition-colors hover:text-[var(--text-primary)] ${
          open
            ? "text-[var(--text-primary)] decoration-[var(--text-muted)]"
            : "decoration-[var(--border)] hover:decoration-[var(--text-muted)]"
        }`}
      >
        {count === 0 ? "No projects yet" : plural(count, "project")}
      </button>
      {open &&
        panel.style &&
        createPortal(
          <div
            ref={panel.panelRef}
            role="dialog"
            aria-label={`Projects that always use ${account}`}
            onKeyDown={onArrows}
            style={{ ...panel.style, maxHeight: Math.min(panel.style.maxHeight ?? 360, 360) }}
            className="z-40 flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
          >
            <AccountProjectList account={account} projects={projects} onToggle={onToggle} />
          </div>,
          document.body,
        )}
    </>
  );
}
