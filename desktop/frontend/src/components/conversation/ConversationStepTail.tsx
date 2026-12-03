import { LINK_BUTTON, MONO, useConversationScope } from "./conversationScope";

// The last lines a running command printed, under its row, and the way to the
// whole of it.
export function ConversationStepTail({ lines }: { lines: string[] }) {
  const { showTerminal } = useConversationScope();
  return (
    <div className="flex flex-col gap-1 pb-2 pl-[30px] pr-3">
      {lines.length > 0 && (
        <div
          aria-live="polite"
          className={`flex flex-col border-l-2 border-[var(--border)] pl-2.5 leading-5 text-[var(--text-muted)] ${MONO}`}
        >
          {lines.map((line, i) => (
            <span key={i} className="truncate whitespace-pre">
              {line}
            </span>
          ))}
        </div>
      )}
      <button type="button" onClick={showTerminal} className={`self-start ${LINK_BUTTON}`}>
        Open in terminal
      </button>
    </div>
  );
}
