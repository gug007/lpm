import { MONO } from "./conversationScope";
import { useStepTones } from "./stepLine";

// Under a running command's row: the command when the row says what it's for,
// as the terminal's ⎿ line does, and the last lines it printed.
export function ConversationStepTail({ command, lines }: { command?: string; lines: string[] }) {
  const tones = useStepTones();
  if (!command && lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 pb-2 pl-[30px] pr-3">
      {command && (
        <span className={`min-w-0 truncate whitespace-pre ${tones.note} ${MONO}`}>
          <span aria-hidden="true">⎿ </span>$ {command}
        </span>
      )}
      {lines.length > 0 && (
        <div
          aria-live="polite"
          className={`flex flex-col border-l-2 border-[var(--border)] pl-2.5 leading-5 ${tones.note} ${MONO}`}
        >
          {lines.map((line, i) => (
            <span key={i} className="truncate whitespace-pre">
              {line}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
