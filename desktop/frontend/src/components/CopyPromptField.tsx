import { samePrompt } from "../copyRuns";
import { InputComposer, type ComposerHistory, type ComposerValue } from "./InputComposer";
import { HELPER_TEXT } from "./ui/fields";

interface CopyPromptFieldProps {
  // `null` while this copy gets the shared prompt.
  own: ComposerValue | null;
  shared: ComposerValue;
  onChange: (own: ComposerValue | null) => void;
  // What the dialog makes: "copy" or "worktree".
  item: string;
  // Who else gets the shared prompt, in words: "the other copies".
  others: string;
  history?: ComposerHistory;
  aiCwd?: string;
}

// The prompt of a copy that starts its own agent: the shared one, kept the same
// as it's edited below, until it's edited here.
export function CopyPromptField({ own, shared, onChange, item, others, history, aiCwd }: CopyPromptFieldProps) {
  const mirrors = own === null && shared.text.trim() !== "";
  return (
    <>
      <InputComposer
        defaultValue={own ?? shared}
        follows={own ? undefined : shared}
        onChange={(value) => {
          if (!samePrompt(value, shared) || value.pending) onChange(value);
          else if (own) onChange(null);
        }}
        placeholder="Prompt for an AI agent (optional)…"
        history={history}
        aiCwd={aiCwd}
      />
      <p className={`mt-1.5 ${HELPER_TEXT}`}>
        {mirrors
          ? `Same prompt as ${others}. Edit it here to change it for this ${item} only.`
          : `Sent to this ${item}'s terminal once it's ready. Leave blank to send nothing.`}
      </p>
    </>
  );
}
