import { memo } from "react";
import { Brain } from "lucide-react";
import { useDetailedChat } from "../../conversation/chatView";
import { thoughtGistOf } from "../../conversation/thoughtGist";
import type { ToolItem } from "../../conversation/types";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationThinking } from "./ConversationThinking";
import { thoughtKey, useKept } from "./useKept";
import { useStepLine, useStepTones } from "./stepLine";

const CARD_LINE = "flex h-8 w-full min-w-0 items-center gap-2 px-3 text-[13px]";
const PLAIN_LINE = "flex h-[22px] w-full min-w-0 items-center gap-1.5 px-1.5 text-[12.5px]";

// What the agent thought before it acted, quieter than its steps: "Thought for
// 31s" and the thought's first sentence, opening to the words when the
// transcript kept them.
export const ConversationThought = memo(function ConversationThought({ item }: { item: ToolItem }) {
  const [open, setOpen] = useKept(thoughtKey(item.id), useDetailedChat());
  const plain = useStepLine();
  const tones = useStepTones();
  const gist = thoughtGistOf(item);
  const line = (
    <>
      {/* As wide as a step's dot, so the words line up with theirs. */}
      <span aria-hidden="true" className="flex w-[7px] shrink-0 justify-center">
        <Brain size={12} className={`shrink-0 ${tones.note}`} />
      </span>
      <span className={`min-w-0 ${tones.note} ${gist ? "shrink-0" : "truncate"}`}>{item.verb}</span>
      {gist && (
        <span title={gist} className={`min-w-0 truncate ${tones.lead}`}>
          <span aria-hidden="true" className={`mr-1.5 ${tones.note}`}>
            ·
          </span>
          {gist}
        </span>
      )}
    </>
  );
  if (!item.thinking) return <div className={plain ? PLAIN_LINE : CARD_LINE}>{line}</div>;
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={() => setOpen(!open)}>
        {line}
      </ConversationFoldRow>
      {open && <ConversationThinking text={item.thinking} />}
    </div>
  );
});
