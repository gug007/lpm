import { memo } from "react";

// What a command printed, in fixed-width letters with its spaces and line
// breaks kept.
export const JobLogBox = memo(function JobLogBox({ text }: { text: string }) {
  return (
    <pre className="m-0 select-text overflow-x-auto whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5 font-mono text-[11.5px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
      {text}
    </pre>
  );
});
