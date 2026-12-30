// What an automation does, as its own page says it: the agent that follows the
// prompt, or the command or action it runs.

import { agentName } from "./agentHandoff";
import { effortsFor } from "./agentModelOptions";
import type { JobInfo } from "./jobsFormat";
import { AI_CLI_OPTIONS, aiModelLabel } from "./types";

export interface JobTask {
  // "Codex · GPT-6 Luna · High", "Command" or "Action".
  by: string;
  text: string;
  code: boolean;
}

/** `defaultAgent` is what a run with none picked uses, null while unknown. */
export function jobTask(
  job: JobInfo,
  defaultAgent: string | null,
  actionLabel: (name: string) => string,
): JobTask | null {
  const text = job.description?.trim();
  if (!job.valid || !text) return null;
  if (job.runKind === "cmd") return { by: "Command", text, code: true };
  if (job.runKind === "action") return { by: "Action", text: actionLabel(text), code: false };
  const { agent = "", model = "", effort = "" } = job;
  const cli = AI_CLI_OPTIONS.find((option) => option.value === (agent || defaultAgent));
  const by = [
    agent || defaultAgent ? agentName(agent || (defaultAgent ?? "")) : "Default agent",
    model && (cli ? aiModelLabel(cli.value, model) : model),
    effort && (effortsFor(cli?.value ?? "", model).find((e) => e.value === effort)?.label ?? effort),
  ];
  return { by: by.filter(Boolean).join(" · "), text, code: false };
}
