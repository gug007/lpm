import { AnswerTabRequest } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { refusedPick } from "./refusedPick";
import { taskRuns } from "./taskRuns";
import type { SpawnTask } from "./types";
import { unusedPrompt } from "./unusedPrompt";

interface Asked {
  project: string;
  task: SpawnTask;
  request: number;
}

interface TaskCheck {
  // Its prompt goes nowhere.
  warning?: string | null;
  // Its agent can't start on the model or level it names.
  error?: string | null;
}

export async function checkTask(project: string, task: SpawnTask): Promise<TaskCheck> {
  if (task.kind === "fork") return {};
  const runs = await taskRuns(project, task);
  if (!runs) return {};
  return {
    warning: unusedPrompt(task, runs),
    error: task.launchModel ? refusedPick(task.launchModel, runs) : null,
  };
}

// The CLI or a phone waits for the answer (`check_task` in tab_requests.rs).
export function answerTaskChecks(): () => void {
  return EventsOn("task-check-request", ({ project, task, request }: Asked) => {
    checkTask(project, task)
      .then((said) => AnswerTabRequest(request, said))
      .catch(() => {});
  });
}
