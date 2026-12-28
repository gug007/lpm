import { describe, expect, it } from "vitest";
import {
  agentMeta,
  findAgent,
  forwardedTo,
  hasChat,
  hasReported,
  isOut,
  shownAgents,
  trayAgents,
  trayKind,
  trayMainStep,
  traySince,
  trayTally,
  typedMessage,
  WORKFLOW,
  type TrayAgent,
} from "./agentsTray";
import type { ConversationItem, ToolItem } from "./types";

const AWAY = "in the background";
const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: "Go" });
const agent = (id: string, extra: Partial<ToolItem> = {}): ToolItem => ({
  id,
  kind: "tool",
  what: "other",
  verb: "Started agent",
  subject: `Agent ${id}`,
  state: "done",
  agent: {},
  ...extra,
});
const away = (id: string, at?: number) => agent(id, { note: AWAY, at });

describe("isOut", () => {
  it("counts one sent to the background until it's back", () => {
    expect(isOut(away("a"), false)).toBe(true);
    expect(isOut(agent("a"), true)).toBe(false);
  });

  it("counts one in the foreground only while the session is live", () => {
    const running = agent("a", { state: "running" });
    expect(isOut(running, true)).toBe(true);
    expect(isOut(running, false)).toBe(false);
  });

  it("lets one whose own transcript says it's over go", () => {
    expect(isOut(agent("a", { note: AWAY, agent: { ended: true } }), true)).toBe(false);
  });
});

describe("trayAgents", () => {
  it("is empty once every agent is back", () => {
    expect(trayAgents([prompt("p"), agent("a"), agent("b")], true)).toEqual([]);
  });

  it("lists every agent from the turn the earliest one out was sent in", () => {
    const items = [prompt("p0"), agent("old"), prompt("p1"), agent("a"), away("b"), prompt("p2"), away("c")];
    const listed = trayAgents(items, true);
    expect(listed.map((a) => [a.id, a.state])).toEqual([
      ["a", "back"],
      ["b", "working"],
      ["c", "working"],
    ]);
    expect(trayTally(listed)).toBe("2 working, 1 back");
  });

  it("counts the list's time from the first agent sent", () => {
    const listed = trayAgents([prompt("p"), agent("a"), away("b", 2_000), away("c", 3_000)], true);
    expect(traySince(listed)).toBe(2_000);
    expect(trayTally(listed)).toBe("2 working, 1 back");
  });

  it("tells one cut off from one that's back", () => {
    const left = agent("a", { state: "running", agent: { steps: 4 } });
    const quiet = agent("q", { note: AWAY, agent: { ended: true, quiet: true } });
    const finished = agent("f", { note: AWAY, agent: { ended: true } });
    const state = (item: ToolItem, live: boolean) => findAgent([item], item.id, live)?.state;
    expect(state(left, false)).toBe("stopped");
    expect(state(left, true)).toBe("working");
    expect(state(quiet, true)).toBe("stopped");
    expect(state(finished, true)).toBe("back");
    expect(state(agent("b", { state: "running", agent: { ended: true } }), true)).toBe("back");
    expect([left, quiet, finished, agent("b")].map(hasReported)).toEqual([false, false, false, true]);
    expect(trayTally(trayAgents([prompt("p"), away("w"), left, quiet, agent("b")], false))).toBe(
      "1 working, 1 back, 2 stopped",
    );
  });

  it("marks one that failed", () => {
    const listed = trayAgents([prompt("p"), away("a"), agent("b", { state: "failed" })], true);
    expect(listed.map((a) => a.state)).toEqual(["working", "failed"]);
  });
});

describe("shownAgents", () => {
  const line = (id: string, state: TrayAgent["state"]): TrayAgent => ({ id, name: id, item: agent(id), state });
  const lines = [line("1", "back"), line("2", "back"), line("3", "working"), line("4", "back"), line("5", "back"), line("6", "working"), line("7", "back")];

  it("shows them all up to five", () => {
    expect(shownAgents(lines.slice(0, 5), null, false)).toHaveLength(5);
  });

  it("keeps the ones at work and the one open, then fills with the ones back", () => {
    const shown = shownAgents(lines, "7", false).map((a) => a.id);
    expect(shown).toEqual(["1", "2", "3", "6", "7"]);
  });

  it("shows every line once unfolded", () => {
    expect(shownAgents(lines, null, true)).toHaveLength(7);
  });
});

describe("findAgent", () => {
  it("finds an agent out or not, and nothing else", () => {
    const items = [prompt("p"), agent("a"), away("b")];
    expect(findAgent(items, "a", true)?.state).toBe("back");
    expect(findAgent(items, "b", true)?.state).toBe("working");
    expect(findAgent(items, "p", true)).toBeNull();
  });
});

describe("forwardedTo", () => {
  it("asks Claude to pass the message on word for word", () => {
    expect(forwardedTo("Find callers", "Also check tests")).toBe(
      'Pass this message on to the "Find callers" agent with SendMessage, word for word:\n\nAlso check tests',
    );
  });

  it("asks once for a message passed on before", () => {
    const before = forwardedTo('Find "all" callers', "Also check tests\n\nand docs");
    expect(typedMessage(before)).toBe("Also check tests\n\nand docs");
    expect(forwardedTo("Find callers", before)).toBe(forwardedTo("Find callers", "Also check tests\n\nand docs"));
    expect(typedMessage("Pass this message on to the team")).toBe("Pass this message on to the team");
  });
});

describe("trayMainStep", () => {
  it("says what main is at", () => {
    const working: TrayAgent = { id: "a", name: "a", state: "working", item: agent("a") };
    const back: TrayAgent = { ...working, id: "b", state: "back" };
    expect(trayMainStep([working, back], { busy: true, asking: false, activity: { verb: "Waiting", subject: "on 3 agents" } })).toBe("Waiting on 3 agents");
    expect(trayMainStep([working, back], { busy: true, asking: false, activity: null })).toBe("Working");
    expect(trayMainStep([working, back], { busy: false, asking: false, activity: null })).toBe("Waiting on 1 agent");
    expect(trayMainStep([back], { busy: false, asking: false, activity: null })).toBe("All agents are back");
    expect(trayMainStep([working, back], { busy: false, asking: true, activity: null })).toBe("Waiting for your answer");
  });
});

describe("trayKind", () => {
  it("names the kind most agents share, so only one that differs says its kind", () => {
    const of = (id: string, kind?: string): TrayAgent => ({ id, name: id, state: "working", item: agent(id, { agent: { kind } }) });
    expect(trayKind([of("a", "Explore"), of("b", "general-purpose"), of("c", "Explore")])).toBe("Explore");
    expect(trayKind([of("a", "general-purpose"), of("b", "Explore")])).toBe("general-purpose");
    expect(trayKind([of("a")])).toBeUndefined();
  });
});

describe("a workflow", () => {
  const workflow = agent("w", { note: AWAY, subject: "zod4-migration-map", agent: { kind: WORKFLOW, now: "2 working · map-routes" } });

  it("is listed while it runs in the background, as one line for its agents", () => {
    const listed = trayAgents([prompt("p"), workflow], false);
    expect(listed.map((a) => [a.name, a.state])).toEqual([["zod4-migration-map", "working"]]);
    expect(trayAgents([prompt("p"), { ...workflow, note: "" }], false)).toEqual([]);
  });

  it("says it's a workflow and has no chat of its own", () => {
    expect(agentMeta(workflow, "1m 4s")).toBe("Workflow · 1m 4s");
    expect(hasChat(workflow)).toBe(false);
    expect(hasChat(agent("a"))).toBe(true);
  });
});
