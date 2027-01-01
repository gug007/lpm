import { useMemo, type ReactNode } from "react";
import type { AgentDialog } from "../../agentDialog";
import { dialogCodeText, fileAsked } from "../../agentDialogCode";
import { askTitle, diffCounts } from "../../conversation/ask";
import { partText } from "../../conversation/cutPart";
import type { ConversationPart as Part, ToolItem } from "../../conversation/types";
import { useAskSummary } from "../../hooks/useAskSummary";
import { diffOffersWrap, hasLongLine } from "../codeWrap";
import { CommandRiskLine } from "../CommandRiskLine";
import { firstChangedLine, parseDiffRows } from "../diffRows";
import { LineCounts } from "../LineCounts";
import { ConversationAskCode } from "./ConversationAskCode";
import { ConversationAskFile } from "./ConversationAskFile";
import { ConversationAskScroll } from "./ConversationAskScroll";
import { ConversationAskTitle } from "./ConversationAskTitle";
import { ConversationPart } from "./ConversationPart";
import { useStepParts } from "./useStepParts";

// It scrolls and says how much is left, so only a file longer than anyone reads
// line by line folds.
const FOLD_LINES = 400;

const offersWrap = (part: Part) => (part.style === "diff" ? diffOffersWrap : hasLongLine)(partText(part));

// What the agent asks to be allowed, whole: what it wants, what for or in which
// folder, and the step it waits on, its command or the diff of its edit in its
// file's colours, or without a step to read, what the dialog shows. What Claude
// says about it under its last rule (a warning, an MCP tool's description) shows
// under the step, then what a command can't undo. `end` closes its first line.
export function ConversationAskStep({
  agent,
  step,
  dialog,
  end,
}: {
  agent: string;
  step?: ToolItem;
  dialog: AgentDialog;
  end?: ReactNode;
}) {
  const { parts, rest } = useStepParts(step);
  const read = useAskSummary(agent, dialog);
  const wants = askTitle(agent, step);
  const path = (wants ? step?.path : undefined) ?? read.path;
  const shown = (parts ?? []).map((part, i) => ({ part, i })).filter(({ part }) => !(path && part.label === "File"));
  // What the step says wins over the screen, which cuts a long one off.
  const said = shown.length > 0 ? parts : null;
  const counts = said ? diffCounts(said) : read.counts;
  const wraps = useMemo(
    () => (said ? said.some(offersWrap) : !!read.code && hasLongLine(dialogCodeText(read.code))),
    [said, read],
  );
  const asksCommand = (part: Part) => part.style === "code" && step?.what === "run";
  const command = said ? shown.find(({ part }) => asksCommand(part))?.part.text : read.command;
  const changedAt = () => {
    const diff = said?.find((part) => part.style === "diff");
    if (diff) return firstChangedLine(parseDiffRows(partText(diff)));
    return said || !read.code || read.code.whole ? 0 : firstChangedLine(read.code.rows);
  };
  const remarks = said ? dialog.remarks : read.remarks;
  return (
    <>
      <ConversationAskTitle end={end}>
        <span className="min-w-0 whitespace-pre-wrap break-words" title={path}>
          {(wants ?? read.title) || `${agent} is asking`}
        </span>
        {counts && <LineCounts {...counts} className="text-xs font-medium leading-none" />}
      </ConversationAskTitle>
      {read.purpose && (
        <p className="-mt-2 select-text whitespace-pre-wrap break-words text-[13px] leading-snug text-[var(--text-secondary)]">
          {read.purpose}
        </p>
      )}
      {path && <ConversationAskFile path={path} opens={fileAsked(dialog.question) !== "create"} wraps={wraps} changedAt={changedAt} />}
      {said ? (
        <ConversationAskScroll text={shown.map(({ part }) => part.text).join("\n")}>
          {shown.map(({ part, i }) => (
            <ConversationPart
              key={i}
              part={part}
              path={step?.path}
              foldLines={FOLD_LINES}
              rest={rest(i)}
              titled={!!wants && shown.length === 1}
              command={asksCommand(part)}
            />
          ))}
        </ConversationAskScroll>
      ) : (
        <ConversationAskCode command={read.command} code={read.code} words={read.words} />
      )}
      {!!remarks?.length && (
        <div className="flex flex-col gap-0.5 text-[13px] leading-snug text-[var(--text-secondary)]">
          {remarks.map((remark, i) => (
            <p key={i} className="break-words">
              {remark}
            </p>
          ))}
        </div>
      )}
      <CommandRiskLine command={command} />
    </>
  );
}
