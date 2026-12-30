import { useState } from "react";
import { ChevronDown, Copy, Folder, Play } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { runBoardTodo } from "../../boardTasks";
import { useLastTodoAgent } from "../../hooks/useLastTodoAgent";
import type { TodoPlace } from "../../todoRunChoices";
import type { Todo } from "../../todos";
import { TodoAgentMenu } from "../todos/TodoAgentMenu";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { choiceClass } from "./boardChoice";

/** Run it, as dropping it on Working does, with a menu for another agent or
 *  another place to run it. */
export function BoardTodoRun({ todo }: { todo: Todo }) {
  const last = useLastTodoAgent();
  const [open, setOpen] = useState(false);
  const run = (agent = last, place?: TodoPlace) => {
    setOpen(false);
    void runBoardTodo(todo, agent, place);
  };
  return (
    <TodoAgentMenu
      open={open}
      onClose={() => setOpen(false)}
      current={last}
      onPick={run}
      anchor={(ref) => (
        <div ref={ref} className="flex items-stretch gap-1">
          <button
            type="button"
            className={choiceClass(false)}
            title={`Start ${agentName(last)} on it, in its own copy of the project`}
            onClick={() => run()}
          >
            <Play size={9} fill="currentColor" aria-hidden />
            Run it
          </button>
          <button
            type="button"
            className={`${choiceClass(false)} px-1`}
            aria-label="Choose the agent and where it runs"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <ChevronDown size={11} aria-hidden />
          </button>
        </div>
      )}
    >
      <ContextMenuItem
        label="Run in a duplicate"
        description="A full copy, uncommitted changes too"
        icon={<Copy size={13} strokeWidth={1.5} />}
        onClick={() => run(last, "copy")}
      />
      <ContextMenuItem
        label="Run in the project itself"
        description="A new tab there, with no copy made"
        icon={<Folder size={13} strokeWidth={1.5} />}
        onClick={() => run(last, "here")}
      />
    </TodoAgentMenu>
  );
}
