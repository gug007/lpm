// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from "vitest";

const { trigger, start, store } = vi.hoisted(() => {
  const trigger = vi.fn();
  return { trigger, start: vi.fn(), store: { projects: [] as unknown[], triggerRemoteAction: trigger } };
});
vi.mock("./store/app", () => ({ useAppStore: { getState: () => store } }));
vi.mock("./sendToNewTab", () => ({
  newTabAgent: (agent: string) => ({ launch: { agent } }),
  startPromptInNewTab: start,
}));

import { continueSession, continueTabs, preferredContinueOption } from "./memoryContinue";
import type { MemorySession } from "./types";

const session: MemorySession = {
  name: "billing-flow",
  title: "Billing flow",
  path: "/home/.lpm/memory/web/billing-flow.md",
  updatedAt: 0,
  size: 0,
  content: "",
};

const ids = (project: string, installed = {}) => continueTabs(project, installed).flatMap((t) => t.options.map((o) => o.id));
const lead = (project: string, installed = {}) => preferredContinueOption(project, continueTabs(project, installed));
const option = (project: string, id: string) =>
  continueTabs(project, {})
    .flatMap((t) => t.options)
    .find((o) => o.id === id)!;

beforeEach(() => {
  window.localStorage.clear();
  trigger.mockClear();
  start.mockClear();
  store.projects = [
    { name: "web", actions: [] },
    {
      name: "api",
      actions: [
        { name: "dev", label: "Dev agent", cmd: "codex --yolo", type: "terminal" },
        { name: "claude", label: "Claude", cmd: "claude", type: "terminal" },
      ],
    },
  ];
});

it("offers the agents the project's computer has", () => {
  expect(ids("web")).toEqual(["claude", "codex", "gemini", "opencode"]);
  expect(ids("web", { claude: false, codex: true, gemini: false, opencode: false })).toEqual(["codex"]);
  expect(ids("web", { claude: false, codex: false, gemini: false, opencode: false })).toEqual([]);
});

it("offers the project's own agent buttons instead, when it has some", () => {
  expect(ids("api", { claude: true, codex: true })).toEqual(["dev", "claude"]);
  expect(lead("api")?.label).toBe("Dev agent");
});

it("starts the agent last started here, then the one picked for this project", () => {
  window.localStorage.setItem("lpm:launchpad:action:v1", "codex");
  expect(lead("web")?.id).toBe("codex");
  continueSession("web", option("web", "gemini"), session);
  expect(lead("web")?.id).toBe("gemini");
  expect(lead("api")?.id).toBe("dev");
  expect(lead("web", { gemini: false })?.id).toBe("codex");
});

it("opens the agent on screen, told which session to go on from", () => {
  continueSession("web", option("web", "claude"), session);
  const [project, launch, prompt, , focus] = start.mock.calls[0];
  expect([project, launch.agent, focus]).toEqual(["web", "claude", true]);
  expect(prompt).toMatch(/^\/lpm-memory billing-flow .*\/billing-flow\.md\. Read it/);

  continueSession("api", option("api", "dev"), session);
  expect(trigger.mock.calls[0][1]).toBe("dev");
  expect(trigger.mock.calls[0][4].prompt).toMatch(/^\$lpm-memory billing-flow /);
});
