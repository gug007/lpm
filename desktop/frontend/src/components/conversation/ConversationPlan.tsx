import type { Todo } from "../../conversation/types";
import { ConversationPlanDone } from "./ConversationPlanDone";
import { ConversationPlanHeading } from "./ConversationPlanHeading";
import { ConversationPlanItems } from "./ConversationPlanItems";
import { SURFACE } from "./conversationScope";

// The agent's to-do list as a checklist: what's done, what it's on, what's left.
// Once every item is done the list has nothing left to tell, so it folds to its line.
export function ConversationPlan({ id, todos }: { id: string; todos: Todo[] }) {
  const done = todos.filter((todo) => todo.state === "done").length;
  if (todos.length > 0 && done === todos.length) return <ConversationPlanDone id={id} todos={todos} />;
  return (
    <section aria-label="Plan" className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE}`}>
      <div className="flex items-center gap-2 text-[13px]">
        <ConversationPlanHeading done={done} total={todos.length} />
      </div>
      <ConversationPlanItems todos={todos} />
    </section>
  );
}
