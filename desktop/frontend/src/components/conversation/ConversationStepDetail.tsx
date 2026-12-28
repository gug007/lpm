import { FileText, Loader2 } from "lucide-react";
import { changeAt } from "../../conversation/preview";
import type { ConversationPart as Part, ToolItem } from "../../conversation/types";
import { ConversationPart } from "./ConversationPart";
import { PILL_BUTTON, useConversationScope } from "./conversationScope";
import { useStepParts } from "./useStepParts";

// A command's output reads from its end: that's where a test run or a build
// says how it went.
const fromEnd = (item: ToolItem, part: Part) =>
  item.what === "run" && (part.label === "Output" || part.label === "Error");

// What a step was given and returned. An edit's change goes under a header
// that names its file, which then needs no part or button of its own. `calm`
// when it opened by itself: it's read once the reader isn't just passing by.
export function ConversationStepDetail({ item, calm = false }: { item: ToolItem; calm?: boolean }) {
  const { openFile } = useConversationScope();
  const { parts: read, error, rest } = useStepParts(item, calm);
  // A subagent started to work on its own reports after its call is over.
  const report = item.agent?.report;
  const parts =
    read && report && !read.some((part) => part.label === "Output")
      ? [...read, { label: "Report", style: "markdown" as const, text: report }]
      : read;
  const change = item.what === "edit" && item.path && parts ? changeAt(parts) : -1;
  const headed = change !== -1;
  const file = headed ? { path: item.path!, added: item.added, removed: item.removed } : undefined;
  const shown = parts?.map((part, i) => ({ part, i })).filter(({ part }) => !(headed && part.label === "File"));

  return (
    <div className="flex min-w-0 flex-col gap-2 px-3 pb-3 pt-0.5">
      {error ? (
        <p className="text-xs text-[var(--accent-red-text)]">{error}</p>
      ) : !shown ? (
        <p className="conversation-wait-in flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Loader2 size={12} className="animate-spin" />
          Loading…
        </p>
      ) : shown.length === 0 && !item.path ? (
        <p className="text-xs text-[var(--text-muted)]">Nothing more to show.</p>
      ) : (
        shown.map(({ part, i }) => (
          <ConversationPart
            key={i}
            id={`${item.id}:${i}`}
            part={i === change ? { ...part, label: undefined } : part}
            file={i === change ? file : undefined}
            path={item.path}
            edit={i === change ? item.id : undefined}
            tail={fromEnd(item, part)}
            rest={rest(i)}
          />
        ))
      )}
      {item.path && !headed && (
        <div>
          <button type="button" onClick={() => openFile(item.path!)} className={PILL_BUTTON}>
            <FileText size={13} />
            Open file
          </button>
        </div>
      )}
    </div>
  );
}
