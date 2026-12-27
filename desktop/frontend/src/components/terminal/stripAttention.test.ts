import { expect, it } from "vitest";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { stripAttention } from "./stripAttention";
import type { StripEntry } from "./TabOverflowChip";

const agent = (label: string, state: PaneAgentStatus["state"]): StripEntry => ({ key: label, label, agent: { state, since: 1 } });
const crashed: StripEntry = { key: "api", label: "api", crashed: true };

it("has nothing to say about tabs that are quiet or working", () => {
  expect(stripAttention([{ key: "t", label: "Terminal 1" }, agent("Claude", "working")])).toBeNull();
});

it("names the tab that needs you", () => {
  expect(stripAttention([agent("Codex", "needs-you"), agent("Claude", "working")])).toEqual({
    mark: "needs-you",
    text: "Codex needs you",
  });
});

it("shows only the most urgent mark, and says the rest", () => {
  expect(stripAttention([agent("Claude", "error"), crashed, agent("Codex", "needs-you"), agent("Pi", "needs-you")])).toEqual({
    mark: "needs-you",
    text: "Codex and Pi need you, api crashed, Claude has a problem",
  });
});

it("speaks of a finished turn only when nothing waits on the user", () => {
  expect(stripAttention([agent("Codex", "done")])).toEqual({ mark: "done", text: "Codex is done" });
  expect(stripAttention([agent("Codex", "done"), crashed])).toEqual({ mark: "crashed", text: "api crashed" });
});
