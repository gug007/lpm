import { EventsOn } from "../../bridge/runtime";
import { AnswerTabRequest } from "../../bridge/commands";
import { refusedTaskPick } from "../refusedPick";
import type { SpawnTask } from "../types";
import { unusedTaskPrompt } from "../unusedPrompt";

interface Asked {
  project: string;
  task: SpawnTask;
  request: number;
}

type Answer = (project: string, task: SpawnTask) => Promise<Record<string, unknown>>;

// What the CLI or a phone waits to hear about a task: whether it can use the prompt
// it came with, and whether its agent can start on the model and level asked for.
const QUESTIONS: Record<string, Answer> = {
  "unused-prompt-request": async (project, task) => ({ warning: await unusedTaskPrompt(project, task) }),
  "refused-pick-request": async (project, task) => ({ error: await refusedTaskPick(project, task) }),
};

export function answerTaskQuestions(): () => void {
  const cancels = Object.entries(QUESTIONS).map(([event, answer]) =>
    EventsOn(event, ({ project, task, request }: Asked) => {
      answer(project, task)
        .then((said) => AnswerTabRequest(request, said))
        .catch(() => {});
    }),
  );
  return () => cancels.forEach((cancel) => typeof cancel === "function" && cancel());
}
