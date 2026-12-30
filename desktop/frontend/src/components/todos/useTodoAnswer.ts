import { useEffect, useState } from "react";
import { AgentRecentAnswers } from "../../../bridge/commands";
import { useTerminalTargets } from "../../store/terminalTargets";
import { todoSession } from "../../todoSession";
import { answerOfRun, type GivenAnswer } from "../../todoResult";
import { readTodoTabRef, type Todo } from "../../todos";

// Its chat can have gone on to other things since.
const LOOK_BACK = 50;

// What a to-do's agent said last in its run, read once from the session it ran
// in. Undefined while being read; null when there's none to show.
export function useTodoAnswer(todo: Todo): string | null | undefined {
  const ref = readTodoTabRef(todo.tab);
  const project = ref?.project ?? todo.project;
  const inTab = useTerminalTargets((s) => (ref ? s.byProject[ref.project]?.find((t) => t.id === ref.tab)?.chat : null));
  const chat = todoSession(todo) ?? inTab;
  const provider = chat?.provider;
  const sessionId = chat?.sessionId;
  const { endedAt } = todo;

  const [answer, setAnswer] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!provider || !sessionId) {
      setAnswer(null);
      return;
    }
    let live = true;
    setAnswer(undefined);
    (AgentRecentAnswers(project, provider, sessionId, LOOK_BACK) as Promise<GivenAnswer[]>).then(
      (given) => live && setAnswer(answerOfRun(given, endedAt)),
      () => live && setAnswer(null),
    );
    return () => {
      live = false;
    };
  }, [project, provider, sessionId, endedAt]);
  return answer;
}
