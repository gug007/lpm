import { useState } from "react";
import { ClearPageErrors } from "../../../bridge/commands";
import { startFix } from "../../ciFix";
import { useBrowserUrls } from "../../store/browserUrls";
import { FixWithAgentItems } from "../FixWithAgentItems";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { useComposerStore } from "../../store/composer";
import { useTerminalTargets } from "../../store/terminalTargets";
import { addToAgentInput } from "./addToAgentInput";
import { PageErrorRow } from "./PageErrorRow";
import { pageErrorsPrompt, worstFirst, type MiniApp } from "./pageErrors";
import { openAgentOf } from "./pickTarget";
import { TargetMark } from "./TargetMark";
import { usePageErrorList } from "./usePageErrors";

interface PageErrorsMenuProps {
  id: string;
  projectName: string;
  app?: MiniApp;
  anchor: HTMLElement;
  onClose: () => void;
}

/** What went wrong on the page, and agents to hand it to: all of it, or
 *  the one error that's open. Nothing is sent until one is picked, and to the
 *  agent already open not even then: it goes in that one's input. */
export function PageErrorsMenu({ id, projectName, app, anchor, onClose }: PageErrorsMenuProps) {
  const list = usePageErrorList(id);
  const [openKey, setOpenKey] = useState<number | null>(null);
  const targets = useTerminalTargets((s) => s.byProject[projectName]);
  const recent = useComposerStore((s) => s.recent[projectName]);
  if (!list || list.errors.length === 0) return null;
  const { more } = list;
  const errors = worstFirst(list.errors);
  const only = errors.find((error) => error.key === openKey);
  const chosen = only ? [only] : errors;
  const agent = openAgentOf(targets ?? [], recent);
  const prompt = () => pageErrorsPrompt(app ?? useBrowserUrls.getState().urls[id] ?? "", chosen);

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
        {agent && (
          <ContextMenuItem
            icon={<TargetMark target={agent} />}
            label={`Add to ${agent.name}’s message`}
            description={`${agent.titled ? `In “${agent.label}”` : "The agent open in this project"}. Nothing is sent yet`}
            onClick={() => {
              onClose();
              addToAgentInput(projectName, agent, `${prompt()} `);
            }}
          />
        )}
        <FixWithAgentItems
          projectName={projectName}
          onFix={(option) => {
            onClose();
            startFix(projectName, option, prompt());
          }}
          note={agent ? "new tab" : undefined}
          description={
            only || errors.length === 1 ? "Opens a new tab with this error" : "Opens a new tab with these errors"
          }
        />
      </div>
    </ContextMenuShell>
  );
}
