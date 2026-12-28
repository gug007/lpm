// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentLimitsMap } from "../../hooks/useAgentLimits";
import { ConversationContextCard } from "./ConversationContextCard";

const reading = (provider: string, accountId: string, updatedAt: number, usedPercent: number) =>
  ({ provider, accountId, updatedAt, weekly: { usedPercent } }) as unknown as AgentLimitsMap[string];

vi.mock("../../hooks/useAgentLimits", () => ({
  useAgentLimits: () => ({
    limits: {
      "claude:default": reading("claude", "", 100, 25),
      "claude:work": reading("claude", "work", 200, 90),
      codex: reading("codex", "", 100, 10),
      "codex:team": reading("codex", "team", 200, 60),
    },
  }),
}));
vi.mock("../../../bridge/commands", () => ({
  TerminalClaudeAccount: async (id: string) => ({ work: "work", side: "side", main: "default" })[id] ?? null,
  TerminalCodexAccount: async (id: string) => (id === "team" ? "team" : null),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function week(provider: "claude" | "codex", terminalId: string) {
  const read = { usage: { used: 1, window: 2, left: 50 }, provider, projectName: "app", terminalId };
  await act(async () => root.render(<ConversationContextCard read={read} />));
  return container.textContent?.match(/this week(\d+)% used/)?.[1];
}

it("says how far into its week the tab's own account is", async () => {
  expect(await week("claude", "main")).toBe("25");
  expect(await week("claude", "work")).toBe("90");
  expect(await week("codex", "team")).toBe("60");
  expect(await week("codex", "main")).toBe("10");
});

it("says nothing of the week for an account with no reading", async () => {
  expect(await week("claude", "side")).toBeUndefined();
});
