import { AI_CLI_OPTIONS, aiEfforts, aiModels, type AICLI, type AIEffortOption } from "./types";
import { getSettings } from "./store/settings";

// Reasoning-effort options for the agent a prompt will actually run with: an
// explicit pick, or the app's default agent when the model is "Default".
// Gemini and OpenCode have no effort control, which hides the Effort picker.
export function effortsFor(agent: string, model = ""): AIEffortOption[] {
  const effective = (agent || (getSettings().aiCli as string) || "claude") as AICLI;
  return aiEfforts(effective, model);
}

// One flat list for a Model picker: the app default, then each agent with its
// models. Values encode "agent|model" so a pick pins both.
export function modelOptions(): { value: string; label: string }[] {
  return [
    { value: "|", label: "Default" },
    ...AI_CLI_OPTIONS.flatMap((cli) => {
      const models = aiModels(cli.value).filter((m) => m.value);
      if (models.length === 0) return [{ value: `${cli.value}|`, label: cli.label }];
      return [
        { value: `${cli.value}|`, label: cli.label },
        ...models.map((m) => ({
          value: `${cli.value}|${m.value}`,
          label: `${cli.label} · ${m.label}`,
        })),
      ];
    }),
  ];
}
