import type { AgentDialog } from "../../agentDialog";
import { askTitle, diffCounts } from "../../conversation/ask";
import type { ToolItem } from "../../conversation/types";
import { ConversationPart } from "./ConversationPart";
import { useStepParts } from "./useStepParts";

// What the agent asks to be allowed, whole: the step it waits on, its command
// or the diff of its edit, and without a step to read, the dialog's own words.
export function ConversationAskStep({ agent, step, dialog }: { agent: string; step?: ToolItem; dialog: AgentDialog }) {
  const { parts } = useStepParts(step);
  const title = askTitle(agent, step);
  const shown = parts?.filter((part) => !(title && part.label === "File")) ?? [];
  const counts = parts ? diffCounts(parts) : null;
  return (
    <>
      {(title || dialog.question) && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
          <span className="min-w-0 break-words" title={step?.path}>{title ?? dialog.question}</span>
          {counts && (
            <span className="text-xs font-medium tabular-nums leading-none">
              <span className="text-[var(--accent-green-text)]">+{counts.added}</span>{" "}
              <span className="text-[var(--accent-red-text)]">−{counts.removed}</span>
            </span>
          )}
        </p>
      )}
      {shown.length > 0 ? (
        <div className="flex max-h-[min(50vh,28rem)] flex-col gap-2 overflow-y-auto">
          {shown.map((part, i) => (
            <ConversationPart key={i} part={part} />
          ))}
        </div>
      ) : (
        dialog.details.length > 0 && (
          <pre className="max-h-[min(50vh,28rem)] select-text overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs text-[var(--text-secondary)]">
            {[...dialog.details, ...(dialog.more ?? [])].join("\n")}
          </pre>
        )
      )}
    </>
  );
}
