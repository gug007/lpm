import { Bell } from "lucide-react";
import { answerLabel, type AskingAgent } from "../quitAsking";

/** Goes to the question an agent is stopped on. */
export function AnswerAgentButton({ agent, onAnswer }: { agent: AskingAgent; onAnswer: (agent: AskingAgent) => void }) {
  return (
    <button
      type="button"
      onClick={() => onAnswer(agent)}
      className="ml-auto flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--accent-amber-text)] transition-colors hover:bg-[var(--bg-hover)]"
    >
      <Bell size={13} aria-hidden="true" />
      {answerLabel(agent)}
    </button>
  );
}
