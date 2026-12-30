import { useState } from "react";
import { FileDiff, RotateCw, SquareTerminal } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { useTodoChat } from "../../hooks/useTodoChat";
import { useBranchPr } from "../../store/branchPr";
import { openTodoChat } from "../../todoChat";
import { prOfRun } from "../../todoResult";
import { runTodoAgain, setTodoStatus } from "../../todoRun";
import type { Todo } from "../../todos";
import { TodoFollowUp } from "./TodoFollowUp";
import { TodoOpenPr } from "./TodoOpenPr";
import { TodoPrPill } from "./TodoPrPill";
import { requestTodoReview, TodoReviewModal, useForgetClosedReview } from "./TodoReviewModal";
import { TodoResultAnswer } from "./TodoResultAnswer";
import { TodoResultFiles } from "./TodoResultFiles";
import { TodoRunOutcome } from "./TodoRunOutcome";
import { TODO_RUN, TODO_SMALL, todoEnded } from "./todoStyles";
import { useTodoResult } from "./useTodoResult";

interface TodoResultCardProps {
  todo: Todo;
  projectLabel: (name: string) => string;
  visible: boolean;
}

// A to-do waiting for review: how its run ended, what its agent said last, the
// files it changed, its pull request and how the last action run went, with the
// next step beside them.
export function TodoResultCard({ todo, projectLabel, visible }: TodoResultCardProps) {
  const { place, answer, files, run, reloadFiles } = useTodoResult(todo, visible);
  const chat = useTodoChat(todo);
  const [reviewing, setReviewing] = useState(false);
  useForgetClosedReview(place && reviewing ? place.root : null);
  const changed = !!files && files.length > 0;
  const branchPr = useBranchPr((s) => (place ? s.entries[place.root] : undefined));
  const pr = prOfRun(branchPr?.pr, files, run);
  const merged = pr?.state === "MERGED";
  const elsewhere = place && place.name !== todo.project;
  const { said, tone, card, rule } = todoEnded(todo);
  const review = () => {
    requestTodoReview();
    setReviewing(true);
  };

  return (
    <div className={`${card} gap-2.5`}>
      <div className="flex min-w-0 items-center gap-2">
        <p className={`shrink-0 text-[13px] font-medium ${todo.ended === "finished" ? "text-[var(--text-primary)]" : tone}`}>
          {agentName(todo.agent)} {todo.ended === "stopped" ? "was stopped" : said}
        </p>
        <span className="flex-1" />
        {place && <TodoRunOutcome project={place.name} since={todo.runAt} />}
      </div>
      {elsewhere && (
        <p className="-mt-1.5 truncate text-[11.5px] text-[var(--text-muted)]">Ran in {projectLabel(place.name)}</p>
      )}
      <TodoResultAnswer answer={answer} />
      {place && files && <TodoResultFiles files={files} run={run} root={place.root} />}

      <div className="flex flex-wrap gap-2 empty:hidden">
        {place && changed && (
          <button type="button" onClick={review} className={TODO_SMALL}>
            <FileDiff size={12} aria-hidden />
            Review changes
          </button>
        )}
        {chat && (
          <button type="button" onClick={() => openTodoChat(todo)} className={TODO_SMALL}>
            <SquareTerminal size={12} aria-hidden />
            {chat === "open" ? "Open tab" : "Open chat"}
          </button>
        )}
        {place && pr && branchPr && (
          <TodoPrPill pr={pr} branch={branchPr.branch} projectName={place.name} projectRoot={place.root} />
        )}
        {place && (
          <TodoOpenPr
            shown={changed && !pr && (!run || run.files.length > 0)}
            projectName={place.name}
            projectRoot={place.root}
            onChanged={reloadFiles}
          />
        )}
      </div>

      {!merged && chat && <TodoFollowUp todo={todo} />}

      <div className={`flex flex-wrap gap-2 border-t pt-2.5 ${rule}`}>
        <button type="button" onClick={() => void setTodoStatus(todo, "done")} className={TODO_RUN}>
          Mark done
        </button>
        {!merged && (
          <>
            <button type="button" onClick={() => void runTodoAgain(todo)} className={TODO_SMALL}>
              <RotateCw size={12} aria-hidden />
              Run again
            </button>
            <button type="button" onClick={() => void setTodoStatus(todo, "todo")} className={TODO_SMALL}>
              Back to To do
            </button>
          </>
        )}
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
