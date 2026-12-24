// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { askDocks, askRow, asksOutOfView, sidebarAsks, type SidebarAsk } from "./sidebarAskDock";
import type { SidebarAgentRow } from "./sidebarAgents";

const agent = (key: string, over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key,
  state: "needs-you",
  title: key,
  provider: "Claude Code",
  terminalId: `%${key}`,
  since: 1000,
  shared: [],
  holdsError: false,
  keys: [key],
  ...over,
});

const ask = (project: string, key = "a"): SidebarAsk => ({
  id: `${project}\n${key}`,
  project,
  label: project,
  agent: agent(key),
});

const rect = (top: number, height: number) => () => ({ top, height, bottom: top + height, width: 260 }) as DOMRect;

/** A list at 100–400 with each agent's block, and each folding row, where asked. */
function listWith(rows: { project: string; key?: string; folds?: string[]; top: number; height?: number }[]) {
  const list = document.createElement("nav");
  list.getBoundingClientRect = rect(100, 300);
  for (const { project, key = "a", folds, top, height = 120 } of rows) {
    const row = document.createElement("div");
    row.getBoundingClientRect = rect(top, height);
    if (folds) {
      row.setAttribute("data-folds", folds.join("\n"));
      list.append(row);
      continue;
    }
    const agents = document.createElement("div");
    agents.dataset.agentRows = project;
    row.setAttribute("data-agent-block", key);
    agents.append(row);
    list.append(agents);
  }
  return list;
}

describe("sidebarAsks", () => {
  const agents: Record<string, SidebarAgentRow[]> = {
    api: [agent("new", { since: 3000 }), agent("busy", { state: "working" })],
    web: [agent("old", { since: 2000 }), agent("undated", { since: null })],
  };
  const asks = (onScreen: string | null) =>
    sidebarAsks([{ name: "api" }, { name: "web" }], (p) => agents[p], (p) => p.toUpperCase(), onScreen);

  it("lists only the agents waiting, longest wait first", () => {
    expect(asks(null).map((a) => a.agent.key)).toEqual(["old", "new", "undated"]);
    expect(asks(null)[0]).toMatchObject({ project: "web", label: "WEB" });
  });

  it("leaves out the one whose tab is on screen", () => {
    expect(asks("%old").map((a) => a.agent.key)).toEqual(["new", "undated"]);
  });

  it("keeps an agent with no tab while no tab is on screen", () => {
    const untabbed = sidebarAsks([{ name: "api" }], () => [agent("x", { terminalId: null })], (p) => p, null);
    expect(untabbed).toHaveLength(1);
  });
});

describe("askRow", () => {
  it("finds the agent's own block, not another project's with the same key", () => {
    const list = listWith([
      { project: "api", top: 0 },
      { project: "web", top: 0 },
    ]);
    expect(askRow(list, ask("web"))?.parentElement?.dataset.agentRows).toBe("web");
  });

  it("falls back to the row that folds its project away", () => {
    const list = listWith([{ project: "", folds: ["api", "web"], top: 0 }]);
    expect(askRow(list, ask("web"))).toBe(list.firstElementChild);
    expect(askRow(list, ask("docs"))).toBeNull();
  });
});

describe("asksOutOfView", () => {
  it("lets go of a question only once all of it shows", () => {
    const past = (top: number) => asksOutOfView(listWith([{ project: "api", top }]), [ask("api")]);
    const id = ask("api").id;
    expect(past(290)).toEqual({ above: [], below: [id] });
    expect(past(280)).toEqual({ above: [], below: [] });
    expect(past(100)).toEqual({ above: [], below: [] });
    expect(past(90)).toEqual({ above: [id], below: [] });
  });

  it("goes by the middle of a question taller than the list", () => {
    const past = (top: number) => asksOutOfView(listWith([{ project: "api", top, height: 400 }]), [ask("api")]);
    expect(past(60)).toEqual({ above: [], below: [] });
    expect(past(250).below).toHaveLength(1);
    expect(past(-150).above).toHaveLength(1);
  });

  it("goes by the folding row of a project folded away", () => {
    const folded = (top: number) =>
      asksOutOfView(listWith([{ project: "", folds: ["api"], top, height: 36 }]), [ask("api")]);
    expect(folded(200)).toEqual({ above: [], below: [] });
    expect(folded(500).below).toEqual([ask("api").id]);
  });

  it("says nothing of an ask with no row", () => {
    expect(asksOutOfView(listWith([]), [ask("api")])).toEqual({ above: [], below: [] });
  });
});

describe("askDocks", () => {
  const [one, two, three] = [ask("one"), ask("two"), ask("three")];
  const all = [one, two, three];

  it("opens on the longest wait and counts the rest", () => {
    expect(askDocks(all, { above: [], below: [three.id, two.id, one.id] }, null, false)).toEqual([
      { end: "below", ask: one, index: 0, count: 3, open: true, next: two.id },
    ]);
  });

  it("goes round the asks past that end", () => {
    const out = { above: [], below: all.map((a) => a.id) };
    const [dock] = askDocks(all, out, three.id, false);
    expect(dock).toMatchObject({ ask: three, index: 2, next: one.id });
  });

  it("opens one end at a time, the other in one line", () => {
    const out = { above: [two.id], below: [one.id, three.id] };
    expect(askDocks(all, out, null, false).map((d) => [d.end, d.ask, d.open])).toEqual([
      ["above", two, false],
      ["below", one, true],
    ]);
    expect(askDocks(all, out, two.id, false).map((d) => [d.end, d.open])).toEqual([
      ["above", true],
      ["below", false],
    ]);
  });

  it("keeps every end to one line while folded", () => {
    const out = { above: [two.id], below: [one.id] };
    expect(askDocks(all, out, one.id, true).map((d) => d.open)).toEqual([false, false]);
  });

  it("moves on once the current ask is answered or back in view", () => {
    expect(askDocks([two, three], { above: [], below: all.map((a) => a.id) }, one.id, false)[0].ask).toBe(two);
    expect(askDocks(all, { above: [], below: [] }, one.id, false)).toEqual([]);
  });
});
