import type { ReactNode } from "react";
import { flattenRunnableActions } from "../actionTree";
import type { RunChoice } from "../copyRuns";
import type { ActionInfo, RunMode } from "../types";
import { ActionPicker } from "./ActionPicker";
import { CollapsibleSection } from "./CollapsibleSection";
import { ShellCommandInput } from "./ShellCommandInput";
import { SegmentedControl } from "./ui/SegmentedControl";
import { HELPER_TEXT } from "./ui/fields";

interface SharedRunSectionProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  // Recap shown while it's closed.
  summary: string;
  run: RunChoice;
  actions: ActionInfo[];
  onMode: (mode: RunMode) => void;
  onActionName: (name: string) => void;
  onCommand: (command: string) => void;
  // "the copy" or "each copy".
  copyRef: string;
  // Says that something else starts in place of the run.
  note?: string;
  // The shared prompt's field, when there is an agent to read it.
  prompt?: ReactNode;
}

// What every copy starts once it's made, unless a copy has its own run.
export function SharedRunSection({
  title,
  open,
  onToggle,
  summary,
  run,
  actions,
  onMode,
  onActionName,
  onCommand,
  copyRef,
  note,
  prompt,
}: SharedRunSectionProps) {
  const options: { value: RunMode; label: string; disabled?: boolean }[] = [
    { value: "none", label: "Nothing" },
    { value: "action", label: "Action", disabled: flattenRunnableActions(actions).length === 0 },
    { value: "command", label: "Command" },
  ];

  return (
    <CollapsibleSection title={title} open={open} onToggle={onToggle} summary={summary}>
      <div className="px-4 py-3">
        <SegmentedControl value={run.mode} options={options} onChange={onMode} fullWidth />

        {run.mode === "action" && (
          <div className="field-reveal">
            <ActionPicker actions={actions} value={run.actionName} onChange={onActionName} />
          </div>
        )}

        {run.mode === "command" && (
          <div className="mt-2 field-reveal">
            <ShellCommandInput value={run.command} onChange={onCommand} autoFocus />
          </div>
        )}

        {run.mode !== "none" && (
          <p className={`mt-1.5 ${HELPER_TEXT}`}>
            {note ??
              (run.mode === "command"
                ? `Runs in a terminal on ${copyRef} as soon as it's created.`
                : `Starts on ${copyRef} in the background as soon as it's created.`)}
          </p>
        )}

        {prompt && <div className="mt-3 field-reveal">{prompt}</div>}
      </div>
    </CollapsibleSection>
  );
}
