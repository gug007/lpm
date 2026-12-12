import { ChevronDown, MessageSquare } from "lucide-react";
import { useState } from "react";
import { count } from "../../count";
import { useComposerStore } from "../../store/composer";
import { useReviewComments, useSavedCount } from "../../store/reviewComments";
import { useTerminalTargets } from "../../store/terminalTargets";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { agentTargets, copyReviewComments, sendReviewComments, targetName } from "./sendReviewComments";

const NO_AGENT = "No agent is running in this project. Start one, then send.";

// Over the diffs while there are comments: how many, and the way to send them
// all to one of the project's agents as one message.
export function ReviewCommentsBar({ project }: { project: string }) {
  const saved = useSavedCount(project);
  const targets = agentTargets(useTerminalTargets((s) => s.byProject[project]));
  const recent = useComposerStore((s) => s.recent[project]);
  const [picked, setPicked] = useState<string | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  if (saved === 0) return null;
  const target =
    targets.find((t) => t.id === picked) ?? targets.find((t) => t.id === recent) ?? targets[0] ?? null;
  const send = () => target && sendReviewComments(project, target);
  return (
    <div className="absolute inset-x-0 bottom-4 z-20 mx-auto flex h-9 w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] pl-3.5 pr-1 text-xs shadow-lg">
      <MessageSquare size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
      <span className="shrink-0 font-medium tabular-nums text-[var(--text-primary)]">
        {count(saved, "comment", "comments")}
      </span>
      <div className="flex min-w-0 items-center">
        <button
          type="button"
          disabled={!target}
          title={target ? `Send every comment to ${targetName(target)} as one message` : NO_AGENT}
          onClick={send}
          className={`h-7 min-w-0 truncate rounded-l-full pl-3 pr-2.5 font-medium ${BTN_PRIMARY_TONE} disabled:opacity-40`}
        >
          {target ? `Send to ${targetName(target)}` : "Send"}
        </button>
        <button
          type="button"
          aria-label="More ways to send"
          aria-expanded={!!menu}
          onClick={(e) => setMenu(menu ? null : e.currentTarget)}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-r-full border-l border-[color-mix(in_srgb,var(--bg-primary)_25%,transparent)] ${BTN_PRIMARY_TONE}`}
        >
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      </div>
      {menu && (
        <ContextMenuShell anchor={menu} side="top" align="end" minWidth={220} onClose={() => setMenu(null)}>
          {targets.map((t) => (
            <ContextMenuItem
              key={t.id}
              label={`Send to ${targetName(t)}`}
              checked={t.id === target?.id}
              onClick={() => {
                setPicked(t.id);
                setMenu(null);
                sendReviewComments(project, t);
              }}
            />
          ))}
          {targets.length === 0 && <ContextMenuItem label="Send" disabled title={NO_AGENT} onClick={() => {}} />}
          <ContextMenuSeparator />
          <ContextMenuItem
            label="Copy as prompt"
            onClick={() => {
              setMenu(null);
              void copyReviewComments(project);
            }}
          />
          <ContextMenuItem
            label="Discard comments"
            destructive
            onClick={() => {
              setMenu(null);
              useReviewComments.getState().clear(project);
            }}
          />
        </ContextMenuShell>
      )}
    </div>
  );
}
