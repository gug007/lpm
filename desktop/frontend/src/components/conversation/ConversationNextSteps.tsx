import { ArrowUp } from "lucide-react";
import { useStore } from "zustand";
import { MAX_NEXT_STEPS, nextStepLabel } from "../../conversation/nextSteps";
import { useComposerWriting } from "../../store/composerWriting";
import { PILL_BUTTON, useConversationScope, useConversationState } from "./conversationScope";
import type { NextStepsFound } from "./nextStepsFound";

// Under the newest reply, the next steps it ends on: each goes in the composer,
// to change or send. They make way for what the reader writes, keeping their
// room so the list doesn't move under them.
export function ConversationNextSteps({ reply, found }: { reply: string; found: NextStepsFound }) {
  const { edit, terminalId = "" } = useConversationScope();
  const writing = useComposerWriting(terminalId);
  const offered = useConversationState((state) => state.nextSteps === reply);
  const steps = useStore(found);
  if (!offered || steps.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Suggested next steps"
      data-find-skip
      className={`mt-2.5 flex flex-wrap gap-2 ${writing ? "invisible" : ""}`}
    >
      {steps.slice(0, MAX_NEXT_STEPS).map((step) => (
        <button
          key={step}
          type="button"
          title={step}
          aria-label={`Put in the composer: ${step}`}
          onClick={() => edit(step)}
          className={`${PILL_BUTTON} min-w-0 max-w-[18rem]`}
        >
          <ArrowUp size={12} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
          <span className="truncate">{nextStepLabel(step)}</span>
        </button>
      ))}
    </div>
  );
}
