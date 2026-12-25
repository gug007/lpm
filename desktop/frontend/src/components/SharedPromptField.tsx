import { useEffect, useRef } from "react";
import { InputComposer, type ComposerHistory, type ComposerValue } from "./InputComposer";
import { HELPER_TEXT } from "./ui/fields";

export interface PromptRuns {
  // Run #1, the project itself.
  currentName: string;
  copies: number;
  // How many of the copies are sent this prompt.
  prompted: number;
}

interface SharedPromptFieldProps {
  // Read once, on mount.
  value: ComposerValue;
  onChange: (value: ComposerValue) => void;
  // "the copy" or "each copy".
  copyRef: string;
  // Set by Run in duplicates, whose first run gets the prompt too.
  runs?: PromptRuns;
  // Bumped to bring the field into view with the keyboard in it.
  focusRequest: number;
  history?: ComposerHistory;
  aiCwd?: string;
}

function promptTitle({ currentName, copies, prompted }: PromptRuns): string {
  if (prompted === 0) return `Prompt for ${currentName}`;
  if (prompted < copies) return `Prompt for ${prompted + 1} of ${copies + 1} runs`;
  return copies === 1 ? "Prompt for both runs" : `Prompt for all ${copies + 1} runs`;
}

function promptNote({ currentName, copies, prompted }: PromptRuns): string {
  if (prompted === 0) return `Only ${currentName} gets this prompt, in its open terminal.`;
  if (prompted < copies) {
    return `${currentName} gets it in its open terminal, the copies without a prompt of their own once they're ready.`;
  }
  const rest = copies === 1 ? "the copy once it's ready" : "the copies once they're ready";
  return `Every run gets this prompt. ${currentName} gets it in its open terminal, ${rest}.`;
}

// The prompt every run gets, except a copy with its own.
export function SharedPromptField({ value, onChange, copyRef, runs, focusRequest, history, aiCwd }: SharedPromptFieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusRequest) ref.current?.scrollIntoView({ block: "nearest" });
  }, [focusRequest]);

  let note = `Sent to ${copyRef}'s terminal once it's ready. Leave blank to send nothing.`;
  if (runs) note = value.text.trim() ? promptNote(runs) : "Nothing is sent while this is blank.";

  return (
    <div ref={ref} className="scroll-mb-6">
      {runs && <p className="text-[13px] font-medium text-[var(--text-primary)]">{promptTitle(runs)}</p>}
      <InputComposer
        onChange={onChange}
        defaultValue={value}
        placeholder="Type a task for an AI agent, and paste or attach images…"
        focusRequest={focusRequest}
        history={history}
        aiCwd={aiCwd}
      />
      <p className={`mt-1.5 ${HELPER_TEXT}`}>{note}</p>
    </div>
  );
}
