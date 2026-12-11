import { Circle, CircleDot, Square, SquareCheck } from "lucide-react";
import type { McpFormAction, McpFormField } from "../../agentDialogMcpForm";
import { BUTTON, MORE, OTHER, PICKED, QUIET } from "./askFormStyle";

// The choices of the list open on the highlighted field. The terminal shows as
// many as fit, so a longer list turns a page at a time.
export function ConversationAskMcpChoices({ field, onAct }: { field: McpFormField; onAct: (action: McpFormAction) => void }) {
  const { choices = [], choicesAbove, choicesBelow } = field;
  return (
    <div className="flex flex-col gap-1.5">
      {!!choicesAbove && (
        <button type="button" className={MORE} onClick={() => onAct({ kind: "more", by: -1 })}>
          {choicesAbove} more above
        </button>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={field.label}>
        {choices.map((choice, i) => {
          const Mark = field.many ? (choice.picked ? SquareCheck : Square) : choice.picked ? CircleDot : Circle;
          return (
            <button
              key={choice.label}
              type="button"
              aria-pressed={choice.picked}
              onClick={() => onAct({ kind: "choose", to: i })}
              className={`${BUTTON} inline-flex items-center gap-1.5 ${choice.picked ? PICKED : OTHER}`}
            >
              <Mark size={13} aria-hidden="true" />
              {choice.label}
            </button>
          );
        })}
        {field.many && (
          <button type="button" className={QUIET} onClick={() => onAct({ kind: "close" })}>
            Done
          </button>
        )}
      </div>
      {!!choicesBelow && (
        <button type="button" className={MORE} onClick={() => onAct({ kind: "more", by: 1 })}>
          {choicesBelow} more below
        </button>
      )}
    </div>
  );
}
