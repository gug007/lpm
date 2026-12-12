import type { AgentDialog } from "../../agentDialog";
import { askTitle, diffCounts } from "../../conversation/ask";
import type { ToolItem } from "../../conversation/types";
import { ConversationAskCode } from "./ConversationAskCode";
import { ConversationPart } from "./ConversationPart";
import { askScroll } from "./askScroll";
import { useStepParts } from "./useStepParts";

// What the agent asks to be allowed, whole: the step it waits on, its command
// or the diff of its edit in its file's colours, and without a step to read,
// what the dialog shows. What Claude says about it under its last rule (a
// warning, an MCP tool's description) shows under the step.
export function ConversationAskStep({ agent, step, dialog }: { agent: string; step?: ToolItem; dialog: AgentDialog }) {
  const { parts } = useStepParts(step);
  const title = askTitle(agent, step);
  const shown = parts?.filter((part) => !(title && part.label === "File")) ?? [];
  const counts = parts ? diffCounts(parts) : null;
  return (
    <>
      {(title || dialog.question) && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
          <span className="min-w-0 whitespace-pre-line break-words" title={step?.path}>{title ?? dialog.question}</span>
          {counts && (
            <span className="text-xs font-medium tabular-nums leading-none">
              <span className="text-[var(--accent-green-text)]">+{counts.added}</span>{" "}
              <span className="text-[var(--accent-red-text)]">−{counts.removed}</span>
            </span>
          )}
        </p>
      )}
      {shown.length > 0 ? (
        <>
          <div className={`flex flex-col gap-2 ${askScroll(shown.map((part) => part.text).join("\n"))}`}>
            {shown.map((part, i) => (
              <ConversationPart key={i} part={part} path={step?.path} />
            ))}
          </div>
          {dialog.remarks && (
            <div className="flex flex-col gap-0.5 text-[13px] leading-snug text-[var(--text-secondary)]">
              {dialog.remarks.map((remark, i) => (
                <p key={i} className="break-words">
                  {remark}
                </p>
              ))}
            </div>
          )}
        </>
      ) : (
        dialog.details.length > 0 && (
          <ConversationAskCode lines={[...dialog.details, ...(dialog.more ?? [])]} question={dialog.question} />
        )
      )}
    </>
  );
}
