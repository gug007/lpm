import { useState } from "react";
import { FileDiff, RotateCw, SquareTerminal } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { useBranchPr } from "../../store/branchPr";
import { lastTodoAgent, openTodoTab, runTodo, setTodoStatus } from "../../todoRun";
import { todoHasTab, type Todo } from "../../todos";
import { TodoOpenPr } from "./TodoOpenPr";
import { requestTodoReview, TodoReviewModal, useForgetClosedReview } from "./TodoReviewModal";
import { TodoResultAnswer } from "./TodoResultAnswer";
import { TodoResultFiles } from "./TodoResultFiles";
import { TodoRunOutcome } from "./TodoRunOutcome";
import { TODO_CARD, TODO_RUN, TODO_SMALL } from "./todoStyles";
import { useTodoResult } from "./useTodoResult";

interface TodoResultCardProps {
  todo: Todo;
  projectLabel: (name: string) => string;
}

// A to-do waiting for review: what its agent said last, what it left changed
// and how the last action run went, with the next step beside them.
export function TodoResultCard({ todo, projectLabel }: TodoResultCardProps) {
  const { place, answer, files, reloadFiles } = useTodoResult(todo);
  const [reviewing, setReviewing] = useState(false);
  useForgetClosedReview(place && reviewing ? place.root : null);
  const changed = !!files && files.length > 0;
  const prOpen = useBranchPr((s) => !!place && s.entries[place.root]?.pr?.state === "OPEN");
  const elsewhere = place && place.name !== todo.project;
  const review = () => {
    requestTodoReview();
    setReviewing(true);
  };
  const runAgain = () => void runTodo(todo, todo.agent || lastTodoAgent(), place?.name ?? todo.project);

  return (
    <div className={`${TODO_CARD} gap-2.5`}>
      <div className="flex min-w-0 items-center gap-2">
        <p className="shrink-0 text-[13px] font-medium text-[var(--text-primary)]">{agentName(todo.agent)} finished</p>
        <span className="flex-1" />
        {place && <TodoRunOutcome project={place.name} since={todo.runAt} />}
      </div>
      {elsewhere && (
        <p className="-mt-1.5 truncate text-[11.5px] text-[var(--text-muted)]">Ran in {projectLabel(place.name)}</p>
      )}
      <TodoResultAnswer answer={answer} />
      {place && files && <TodoResultFiles files={files} root={place.root} />}

      <div className="flex flex-wrap gap-2">
        {place && changed && (
          <button type="button" onClick={review} className={TODO_SMALL}>
            <FileDiff size={12} aria-hidden />
            Review changes
          </button>
        )}
        {todoHasTab(todo) && (
          <button type="button" onClick={() => openTodoTab(todo)} className={TODO_SMALL}>
            <SquareTerminal size={12} aria-hidden />
            Open tab
          </button>
        )}
        {place && (
          <TodoOpenPr shown={changed && !prOpen} projectName={place.name} projectRoot={place.root} onChanged={reloadFiles} />
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-[var(--accent-blue)]/25 pt-2.5">
        <button type="button" onClick={() => void setTodoStatus(todo, "done")} className={TODO_RUN}>
          Mark done
        </button>
        <button type="button" onClick={runAgain} className={TODO_SMALL}>
          <RotateCw size={12} aria-hidden />
          Run again
        </button>
        <button type="button" onClick={() => void setTodoStatus(todo, "todo")} className={TODO_SMALL}>
          Back to To do
        </button>
      </div>

      {place && reviewing && (
        <TodoReviewModal
          projectName={place.name}
          projectRoot={place.root}
          title={`Changes in ${projectLabel(place.name)}`}
          onClose={() => {
            setReviewing(false);
            reloadFiles();
          }}
        />
      )}
    </div>
  );
}
