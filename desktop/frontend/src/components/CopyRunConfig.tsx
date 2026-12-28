import { ActionPicker } from "./ActionPicker";
import { ShellCommandInput } from "./ShellCommandInput";
import { CopyPromptField } from "./CopyPromptField";
import { CopyTaskField } from "./CopyTaskField";
import type { ComposerHistory, ComposerValue } from "./InputComposer";
import { SegmentedControl } from "./ui/SegmentedControl";
import { HELPER_TEXT } from "./ui/fields";
import { flattenRunnableActions } from "../actionTree";
import { standIn, standInNote } from "../copyRuns";
import type { ActionInfo, AICLI, CopyOverride, CopyRunMode } from "../types";

const OPTIONS: { value: CopyRunMode; label: string }[] = [
  { value: "default", label: "Same as the rest" },
  { value: "none", label: "Nothing" },
  { value: "action", label: "Action" },
  { value: "command", label: "Command" },
];

interface CopyRunConfigProps {
  actions: ActionInfo[];
  // The agent in the terminal the prompt was typed for, if it was.
  tabAgent: AICLI | null;
  override: CopyOverride | null;
  // What it does without a run of its own, in a sentence.
  sharedNote: string;
  sharedPrompt: ComposerValue;
  // Its own task while every copy has one, in place of the shared prompt.
  task?: ComposerValue;
  onTask: (task: ComposerValue) => void;
  // Whether what it runs, its own or the shared run, starts an agent.
  hasAgent: boolean;
  // What the dialog makes: "copy" or "worktree".
  item: string;
  // Who else gets the shared prompt, in words: "the other copies".
  others: string;
  onChangeMode: (mode: CopyRunMode) => void;
  onPatchOverride: (patch: Partial<CopyOverride>) => void;
  // Same prompt affordances as the shared default's composer (history recall,
  // AI-edit), wired to this project.
  history?: ComposerHistory;
  aiCwd?: string;
}

export function CopyRunConfig({
  actions,
  tabAgent,
  override,
  sharedNote,
  sharedPrompt,
  task,
  onTask,
  hasAgent,
  item,
  others,
  onChangeMode,
  onPatchOverride,
  history,
  aiCwd,
}: CopyRunConfigProps) {
  const active: CopyRunMode = override ? override.mode : "default";
  const noActions = flattenRunnableActions(actions).length === 0;
  const instead = override && standIn(override, override.prompt ?? sharedPrompt, actions, tabAgent);
  const options = OPTIONS.map((o) =>
    o.value === "action" ? { ...o, disabled: noActions } : o,
  );

  return (
    <div className="border-l border-[var(--border)] pl-3">
      <SegmentedControl
        value={active}
        options={options}
        onChange={onChangeMode}
        fullWidth
      />

      {override?.mode === "action" && (
        <ActionPicker
          actions={actions}
          value={override.actionName}
          onChange={(name) => onPatchOverride({ actionName: name })}
        />
      )}

      {override?.mode === "command" && (
        <div className="mt-2">
          <ShellCommandInput
            value={override.command}
            onChange={(value) => onPatchOverride({ command: value })}
            autoFocus
          />
        </div>
      )}

      {override && instead && (
        <p className={`mt-1.5 ${HELPER_TEXT}`}>
          {standInNote(override, instead.name, actions, `this ${item}`)}
        </p>
      )}

      {!override ? (
        <p className={`mt-2 ${HELPER_TEXT} [overflow-wrap:anywhere]`}>{sharedNote}</p>
      ) : override.mode === "none" ? (
        <p className={`mt-2 ${HELPER_TEXT}`}>Nothing runs on this {item}.</p>
      ) : (
        !hasAgent && (
          <p className={`mt-1.5 ${HELPER_TEXT}`}>
            {override.mode === "command"
              ? `Runs in a terminal on this ${item} as soon as it's created.`
              : `Starts on this ${item} in the background as soon as it's created.`}
          </p>
        )
      )}

      {hasAgent &&
        (task ? (
          <CopyTaskField task={task} onChange={onTask} item={item} history={history} aiCwd={aiCwd} />
        ) : (
          override && (
            <CopyPromptField
              own={override.prompt}
              shared={sharedPrompt}
              onChange={(prompt) => onPatchOverride({ prompt })}
              item={item}
              others={others}
              history={history}
              aiCwd={aiCwd}
            />
          )
        ))}
    </div>
  );
}
