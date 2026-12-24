import { describe, expect, it } from "vitest";
import { ALL_SERVICES } from "./paneTree";
import { countLayoutPanes, prepareLayout, type SavedLayoutNode, type SavedLayoutTab } from "./savedLayouts";
import { hasAgentOpen, starterLayouts } from "./starterLayouts";
import type { ActionInfo } from "./types";

const claude: SavedLayoutTab = { label: "Claude Code", agent: "claude" };
const byName = (layouts: { name: string; root: SavedLayoutNode }[], name: string) =>
  layouts.find((l) => l.name === name)!.root;
const leaf = (tabs: SavedLayoutTab[]): SavedLayoutNode => ({ kind: "leaf", tabs, activeTabIdx: 0 });

describe("starterLayouts", () => {
  it("offers two agents, an agent with the logs, and a grid", () => {
    const layouts = starterLayouts({ agent: claude, agentOpen: false, services: ["web", "api"] });
    expect(layouts.map((l) => [l.name, countLayoutPanes(l.root)])).toEqual([
      ["Two agents", 2],
      ["Agent and logs", 3],
      ["Grid of four", 4],
    ]);
    const logs = byName(layouts, "Agent and logs");
    expect(logs.kind === "split" && logs.a).toMatchObject({ tabs: [claude] });
    expect(logs.kind === "split" && logs.b.kind === "split" && logs.b.a).toMatchObject({ service: ALL_SERVICES, tabs: [] });
  });

  it("leaves the first pane to an agent that's open already", () => {
    const [two] = starterLayouts({ agent: claude, agentOpen: true, services: [] });
    expect(two.root.kind === "split" && two.root.a).toMatchObject({ tabs: [] });
    expect(two.root.kind === "split" && two.root.b).toMatchObject({ tabs: [claude] });
  });

  it("puts terminals where the logs would be while nothing runs", () => {
    const layouts = starterLayouts({ agent: claude, agentOpen: false, services: [] });
    expect(layouts.map((l) => l.name)).toContain("Agent and shells");
  });

  it("offers no agent layouts without an agent", () => {
    expect(starterLayouts({ agent: null, agentOpen: false, services: ["web"] }).map((l) => l.name)).toEqual(["Grid of four"]);
  });

  it("keeps the log's pane free of a shell when it opens", () => {
    const layouts = starterLayouts({ agent: claude, agentOpen: false, services: ["web"] });
    const opened = prepareLayout(byName(layouts, "Agent and logs"), [], false);
    expect(opened.kind === "split" && opened.b.kind === "split" && opened.b.a).toMatchObject({ service: "web", tabs: [] });
  });
});

it("sees an agent started from an action", () => {
  const actions = [{ name: "review", label: "Review", cmd: "claude --model opus" }] as ActionInfo[];
  expect(hasAgentOpen(leaf([{ label: "Review", actionName: "review" }]), actions)).toBe(true);
  expect(hasAgentOpen(leaf([{ label: "Terminal" }]), actions)).toBe(false);
  expect(hasAgentOpen(null, actions)).toBe(false);
});
