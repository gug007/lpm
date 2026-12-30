import { Loader2 } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { useTodoNeedsYou } from "../../hooks/useTodosAsking";
import { openTodoChat } from "../../todoChat";
import { todoHasTab, type Todo } from "../../todos";
import { BellIcon } from "../icons";
import { TODO_CARD, TODO_CARD_ASKS, TODO_RUN, TODO_SMALL } from "./todoStyles";

// A to-do whose agent is at it, or has stopped to ask something.
export function TodoRunningCard({ todo }: { todo: Todo }) {
  const asks = useTodoNeedsYou(todo);
  return (
    <div className={`${asks ? TODO_CARD_ASKS : TODO_CARD} gap-2`}>
      <p
        className={`flex items-center gap-2 text-[13px] font-medium ${asks ? "text-[var(--accent-amber-text)]" : "text-[var(--text-primary)]"}`}
      >
        {asks ? <BellIcon /> : <Loader2 size={13} className="animate-spin" />}
        {asks ? `${agentName(todo.agent)} needs you` : `${agentName(todo.agent)} is working`}
      </p>
      <p className="text-[12px] text-[var(--text-secondary)]">
        {asks
          ? "It stopped to ask you something. Answer in its tab and it carries on."
          : "When its turn ends, this waits for your review."}
      </p>
      {todoHasTab(todo) && (
        <button
          type="button"
          onClick={() => openTodoChat(todo)}
          className={`${asks ? TODO_RUN : TODO_SMALL} self-start`}
        >
          Open tab
        </button>
      )}
    </div>
  );
}
