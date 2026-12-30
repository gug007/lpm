import { Check, SquareTerminal } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { useTodoChat } from "../../hooks/useTodoChat";
import { relativeAgo } from "../../relativeTime";
import { openTodoChat } from "../../todoChat";
import { ranFor } from "../../todoResult";
import { setTodoStatus } from "../../todoRun";
import type { Todo } from "../../todos";
import { TodoResultAnswer } from "./TodoResultAnswer";
import { TODO_SMALL } from "./todoStyles";
import { useTodoAnswer } from "./useTodoAnswer";

// A done to-do that an agent ran: which one and when, what it said last, and
// the way back into that chat.
export function TodoDoneCard({ todo }: { todo: Todo }) {
  const answer = useTodoAnswer(todo);
  const chat = useTodoChat(todo);
  const when = relativeAgo(Math.floor((todo.endedAt || todo.doneAt) / 1000));
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--border)] p-3">
      <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
        <Check size={13} strokeWidth={2.4} aria-hidden className="shrink-0 text-[var(--accent-green)]" />
        <span className="truncate">{agentName(todo.agent)} did it</span>
        <span className="flex-1" />
        <span className="shrink-0 text-[12px] font-normal text-[var(--text-muted)]">
          {[when, ranFor(todo.workedMs)].filter(Boolean).join(" · ")}
        </span>
      </div>
      <TodoResultAnswer answer={answer} />
      <div className="flex flex-wrap gap-2">
        {chat && (
          <button type="button" onClick={() => openTodoChat(todo)} className={TODO_SMALL}>
            <SquareTerminal size={12} aria-hidden />
            Open chat
          </button>
        )}
        <button type="button" onClick={() => void setTodoStatus(todo, "todo")} className={TODO_SMALL}>
          Mark not done
        </button>
      </div>
    </div>
  );
}
