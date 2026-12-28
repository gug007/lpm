import type { ComposerValue } from "../composerValue";
import { InputComposer, type ComposerHistory } from "./InputComposer";
import { HELPER_TEXT } from "./ui/fields";

interface CopyTaskFieldProps {
  task: ComposerValue;
  onChange: (task: ComposerValue) => void;
  // "copy" or "worktree".
  item: string;
  history?: ComposerHistory;
  aiCwd?: string;
}

// A copy's own task beside its run: the one its field in the list of tasks holds.
export function CopyTaskField({ task, onChange, item, history, aiCwd }: CopyTaskFieldProps) {
  return (
    <>
      <InputComposer
        defaultValue={task}
        follows={task}
        onChange={onChange}
        placeholder="Task for an AI agent (optional)…"
        history={history}
        aiCwd={aiCwd}
      />
      <p className={`mt-1.5 ${HELPER_TEXT}`}>
        Sent to this {item} only, once it's ready. Leave blank to send nothing.
      </p>
    </>
  );
}
