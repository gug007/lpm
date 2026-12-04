import { LINK_BUTTON, MONO, useConversationScope } from "./conversationScope";

// Under a running command's row: the command when the row says what it's for,
// as the terminal's ⎿ line does, the last lines it printed, and the way to the
// whole of it.
export function ConversationStepTail({ command, lines }: { command?: string; lines: string[] }) {
  const { showTerminal } = useConversationScope();
  const open = (placed: string) => (
    <button type="button" onClick={showTerminal} className={`${placed} ${LINK_BUTTON}`}>
      Open in terminal
    </button>
  );
  return (
    <div className="flex flex-col gap-1 pb-2 pl-[30px] pr-3">
      {command && (
        <div className="flex min-w-0 items-center gap-3">
          <span className={`min-w-0 truncate whitespace-pre text-[var(--text-muted)] ${MONO}`}>
            <span aria-hidden="true">⎿ </span>$ {command}
          </span>
          {open("shrink-0")}
        </div>
      )}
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
      {!command && open("self-start")}
    </div>
  );
}
