import { promptAgent } from "./promptSlot";
import { detectAICLI } from "./slashCommands";

// What a queued task types after its command. Someone else's text, such as an
// issue's, goes to an agent and nowhere else: typed into a shell, it would run. An
// agent whose own task the prompt can't take the place of isn't sent it.
export function spawnPrompt(
  task: { prompt?: string | string[]; agentOnly?: boolean },
  cmd: string | undefined,
): string | string[] | undefined {
  if (detectAICLI(cmd)) return promptAgent(cmd) ? task.prompt : undefined;
  return task.agentOnly ? undefined : task.prompt;
}
