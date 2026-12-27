import type { Todo } from "../../conversation/types";
import { ConversationPlanDone } from "./ConversationPlanDone";
import { ConversationPlanHeading } from "./ConversationPlanHeading";
import { ConversationPlanItems } from "./ConversationPlanItems";
import { ConversationPlanShort } from "./ConversationPlanShort";
import { SURFACE } from "./conversationScope";

// A plan with more items than this is cut to what matters now.
const SHORT_FROM = 6;

// The agent's to-do list as a checklist: what's done, what it's on, what's left.
// Once every item is done the list has nothing left to tell, so it folds to its line.
// The one under the live turn, `turn`, stays short while it's long.
export function ConversationPlan({ id, todos, turn }: { id: string; todos: Todo[]; turn?: string }) {
  const done = todos.filter((todo) => todo.state === "done").length;
  if (todos.length > 0 && done === todos.length) return <ConversationPlanDone id={id} todos={todos} />;
  return (
    <section aria-label="Plan" className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE}`}>
      <div className="flex items-center gap-2 text-[13px]">
        <ConversationPlanHeading done={done} total={todos.length} />
      </div>
      {turn !== undefined && todos.length > SHORT_FROM ? (
        <ConversationPlanShort turn={turn} todos={todos} />
      ) : (
        <ConversationPlanItems todos={todos} />
      )}
    </section>
  );
}
