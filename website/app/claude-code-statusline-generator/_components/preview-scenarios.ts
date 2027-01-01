import type { Agent } from "./layout-share-hash";

export type ScenarioId = "start" | "mid" | "long";

export type Scenario = {
  id: ScenarioId;
  label: string;
  notes: Record<Agent, string>;
  ctx: number | null;
  claude: Record<string, string>;
  codex: Record<string, string>;
};

export const DEFAULT_SCENARIO: ScenarioId = "mid";

export const SCENARIOS: Scenario[] = [
  {
    id: "start",
    label: "Just started",
    notes: {
      claude:
        "Just opened, before the first reply: no context or usage figures yet, cost $0.00, time 0m.",
      codex: "Just opened, before the first reply: Codex has no usage figures yet.",
    },
    ctx: null,
    claude: {
      "five-hour": "",
      weekly: "",
      "five-hour-reset": "",
      "weekly-reset": "",
      cost: "$0.00",
      duration: "0m",
      lines: "",
      pr: "",
    },
    codex: {
      "pull-request-number": "",
      "context-remaining": "",
      "context-used": "",
      "five-hour-limit": "",
      "weekly-limit": "",
      "used-tokens": "",
      "total-input-tokens": "In 0",
      "total-output-tokens": "Out 0",
      "thread-credits": "",
      "estimated-thread-cost": "",
      "run-state": "Ready",
      "task-progress": "",
      "thread-name": "",
      "thread-title": "019f8f…",
    },
  },
  {
    id: "mid",
    label: "Mid session",
    notes: {
      claude: "A session in progress, with sample values.",
      codex: "A session in progress, with sample values.",
    },
    ctx: 42,
    claude: {},
    codex: {},
  },
  {
    id: "long",
    label: "Long session",
    notes: {
      claude: "Hours in: context, usage, cost and time have grown.",
      codex: "Hours in: context, usage and tokens have grown.",
    },
    ctx: 87,
    claude: {
      "five-hour": "71",
      weekly: "58",
      "five-hour-reset": "48m",
      "weekly-reset": "2d 9h",
      cost: "$12.87",
      duration: "3h 12m",
      lines: "+1204 -318",
    },
    codex: {
      "branch-changes": "+412 -97",
      "context-remaining": "Context 18% left",
      "context-used": "Context 82% used",
      "five-hour-limit": "5h 29% left",
      "weekly-limit": "Weekly 42% left",
      "used-tokens": "214K tokens",
      "total-input-tokens": "In 196K",
      "total-output-tokens": "Out 18.2K",
      "thread-credits": "41.3 credits",
      "estimated-thread-cost": "~$1.65",
      "run-state": "Ready",
      "task-progress": "Tasks 4/4",
    },
  },
];

export const scenarioById = (id: ScenarioId) =>
  SCENARIOS.find((scenario) => scenario.id === id) ?? SCENARIOS[1];

export const SAMPLE_SCENARIO = scenarioById(DEFAULT_SCENARIO);
