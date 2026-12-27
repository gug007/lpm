import type { AgentDialog } from "../../agentDialog";
import { askPurpose, askTitle, diffCounts } from "../../conversation/ask";
import type { ToolItem } from "../../conversation/types";
import { ConversationAskCode } from "./ConversationAskCode";
import { ConversationAskScroll } from "./ConversationAskScroll";
import { ConversationPart } from "./ConversationPart";
import { useStepParts } from "./useStepParts";

// It scrolls and says how much is left, so only a file longer than anyone reads
// line by line folds.
const FOLD_LINES = 400;

// What the agent asks to be allowed, whole: the step it waits on, its command
// or the diff of its edit in its file's colours, and without a step to read,
// what the dialog shows. What Claude says about it under its last rule (a
// warning, an MCP tool's description) shows under the step.
export function ConversationAskStep({ agent, step, dialog }: { agent: string; step?: ToolItem; dialog: AgentDialog }) {
  const { parts, rest } = useStepParts(step);
  const title = askTitle(agent, step);
  const shown = (parts ?? []).map((part, i) => ({ part, i })).filter(({ part }) => !(title && part.label === "File"));
  const counts = parts ? diffCounts(parts) : null;
  const purpose = askPurpose(step, dialog);
  return (
    <>
      {(title || dialog.question) && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
          <span className="min-w-0 whitespace-pre-wrap break-words" title={step?.path}>{title ?? dialog.question}</span>
          {counts && (
            <span className="text-xs font-medium tabular-nums leading-none">
              <span className="text-[var(--accent-green-text)]">+{counts.added}</span>{" "}
              <span className="text-[var(--accent-red-text)]">−{counts.removed}</span>
            </span>
          )}
        </p>
      )}
      {purpose && (
        <p className="-mt-1.5 select-text break-words text-[13px] leading-snug text-[var(--text-secondary)]">{purpose}</p>
      )}
      {shown.length > 0 ? (
        <>
          <ConversationAskScroll text={shown.map(({ part }) => part.text).join("\n")}>
            {shown.map(({ part, i }) => (
              <ConversationPart key={i} part={part} path={step?.path} foldLines={FOLD_LINES} rest={rest(i)} />
            ))}
          </ConversationAskScroll>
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
