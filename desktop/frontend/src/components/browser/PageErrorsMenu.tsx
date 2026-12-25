import { useState } from "react";
import { ClearPageErrors } from "../../../bridge/commands";
import { startFix } from "../../ciFix";
import { useBrowserUrls } from "../../store/browserUrls";
import { FixWithAgentItems } from "../FixWithAgentItems";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { PageErrorRow } from "./PageErrorRow";
import { pageErrorsPrompt, worstFirst } from "./pageErrors";
import { usePageErrorList } from "./usePageErrors";

interface PageErrorsMenuProps {
  id: string;
  projectName: string;
  anchor: HTMLElement;
  onClose: () => void;
}

/** What went wrong on the tab's page, and agents to hand it to: all of it, or
 *  the one error that's open. Nothing is sent until one is picked. */
export function PageErrorsMenu({ id, projectName, anchor, onClose }: PageErrorsMenuProps) {
  const list = usePageErrorList(id);
  const [openKey, setOpenKey] = useState<number | null>(null);
  if (!list || list.errors.length === 0) return null;
  const { more } = list;
  const errors = worstFirst(list.errors);
  const only = errors.find((error) => error.key === openKey);
  const chosen = only ? [only] : errors;

  return (
    <ContextMenuShell anchor={anchor} align="end" minWidth={320} onClose={onClose}>
      <div className="w-[min(420px,calc(100vw-16px))]">
        <div className="flex items-center justify-between px-3 pb-1 pt-1">
          <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
            Errors on this page
          </span>
          <button
            type="button"
            onClick={() => {
              ClearPageErrors(id).catch(() => {});
              onClose();
            }}
            className="rounded px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Clear
          </button>
        </div>
        <div className="max-h-[min(24rem,50vh)] overflow-y-auto">
          {errors.map((error) => (
            <PageErrorRow
              key={error.key}
              error={error}
              open={error === only}
              onToggle={() => setOpenKey(error === only ? null : error.key)}
            />
          ))}
        </div>
        {more > 0 && (
          <div className="px-3 py-1 text-[10px] text-[var(--text-muted)]">and {more.toLocaleString()} more not listed</div>
        )}
        <ContextMenuSeparator />
        <FixWithAgentItems
          projectName={projectName}
          onFix={(option) => {
            onClose();
            startFix(projectName, option, pageErrorsPrompt(useBrowserUrls.getState().urls[id] ?? "", chosen));
          }}
          description={
            only || errors.length === 1 ? "Opens a new tab with this error" : "Opens a new tab with these errors"
          }
        />
      </div>
    </ContextMenuShell>
  );
}
