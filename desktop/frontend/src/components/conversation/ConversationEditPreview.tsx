import { changeAt } from "../../conversation/preview";
import type { ToolItem } from "../../conversation/types";
import { ConversationPart } from "./ConversationPart";
import { LINK_BUTTON, useConversationScope } from "./conversationScope";
import { useStepParts } from "./useStepParts";
import { useKept } from "./useKept";

const PREVIEW_LINES = 6;

// The diff of the newest edit in the turn the agent is working on, under its
// row: its first lines, the rest on asking, and the way to the whole diff.
export function ConversationEditPreview({ item }: { item: ToolItem }) {
  const { openDiff } = useConversationScope();
  const { parts, rest } = useStepParts(item);
  const [whole, setWhole] = useKept(`preview:${item.id}`);
  const at = parts ? changeAt(parts) : -1;
  const part = parts?.[at];
  if (!part) return null;
  const lines = part.text.replace(/\n+$/, "").split("\n");
  const folds = !whole && lines.length > PREVIEW_LINES;
  const shown = folds
    ? { style: part.style, text: lines.slice(0, PREVIEW_LINES).join("\n") }
    : { ...part, label: undefined };
  return (
    <div className="flex min-w-0 flex-col gap-1.5 px-3 pb-3 pt-0.5">
      <ConversationPart id={`preview:${item.id}`} part={shown} path={item.path} edit={item.id} rest={rest(at)} />
      <div className="flex items-center gap-3">
        {folds && (
          <button type="button" onClick={() => setWhole(true)} className={LINK_BUTTON}>
            {part.later ? "Show more lines" : `Show all ${lines.length} lines`}
          </button>
        )}
        {item.path && (
          <button type="button" onClick={() => openDiff(item.path!)} className={LINK_BUTTON}>
            Open diff
          </button>
        )}
      </div>
    </div>
  );
}
