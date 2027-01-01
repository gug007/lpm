import type { SessionRow } from "../../agentSessions";
import { useLastAnswerOf, type LastAnswer } from "../../hooks/useLastAnswerOf";

const SAID: Record<Extract<LastAnswer, string>, string> = {
  none: "No answer yet",
  unreadable: "Its answers can't be read here",
};

interface ResumeSessionLastAnswerProps {
  projectName: string;
  row: SessionRow | null;
}

/** Where the highlighted session stopped. Always as tall, so the list over it stays put. */
export function ResumeSessionLastAnswer({ projectName, row }: ResumeSessionLastAnswerProps) {
  const answer = useLastAnswerOf(projectName, row);
  return (
    <div className="h-[74px] shrink-0 border-t border-[var(--border)] px-5 pt-2.5">
      <div className="text-[11px] leading-4 text-[var(--text-muted)]">Last answer</div>
      {answer && (
        <p
          className={`mt-0.5 line-clamp-2 text-[12px] leading-[17px] [overflow-wrap:anywhere] ${
            typeof answer === "string" ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"
          }`}
        >
          {typeof answer === "string" ? SAID[answer] : answer.text}
        </p>
      )}
    </div>
  );
}
