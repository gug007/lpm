import { shortPlan } from "../../conversation/shortPlan";
import type { Todo } from "../../conversation/types";
import { ConversationPlanItems } from "./ConversationPlanItems";
import { ConversationTodoMark } from "./ConversationTodoMark";
import { useFold } from "./conversationScope";

// A long plan while the agent works through it: what's done on one line, what
// it's on, the two after and how many are left. Opened, it stays whole for the
// turn, whichever items are ticked off meanwhile.
export function ConversationPlanShort({ turn, todos }: { turn: string; todos: Todo[] }) {
  const [whole, toggle] = useFold(`plan-all:${turn}`);
  const { done, next, left, after } = shortPlan(todos);
  const more = left > 0 ? `${left} more${after ? " after these" : ""} · ` : "";
  return (
    <div className="flex flex-col gap-1">
      {!whole && done > 0 && (
        <p className="flex items-center gap-2 text-[13px] leading-[1.4] text-[var(--text-muted)]">
          <ConversationTodoMark state="done" />
          {done} done
        </p>
      )}
      <ConversationPlanItems todos={whole ? todos : next} />
      <button
        type="button"
        aria-expanded={whole}
        onClick={toggle}
        className="self-start pl-5 text-xs font-medium leading-[18px] text-[var(--accent-blue)] hover:underline"
      >
        {whole ? "Show less" : `${more}Show all ${todos.length}`}
      </button>
    </div>
  );
}
