import { describe, expect, it } from "vitest";
import { closableIdle, openAgentLines } from "./openAgentLines";
import { keptTerminalsFrom, openAgentsOf } from "./openAgents";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import type { ProjectInfo, ProjectTab, StatusEntry } from "./types";

type Project = Pick<ProjectInfo, "statusEntries" | "seenEntries" | "scheduledPanes" | "tabs">;
const project = (more: Partial<Project> = {}): Project => ({ statusEntries: [], ...more });
const reports = (paneID: string) => ({ key: `claude_code_${paneID}`, value: "Done", paneID }) as StatusEntry;
const target = (id: string, more: Partial<TerminalTargetInfo> = {}): TerminalTargetInfo => ({
  id,
  label: id,
  emoji: "",
  historyKey: `key-${id}`,
  agent: "claude",
  ...more,
});
const ids = (agents: { terminalId: string }[]) => agents.map((a) => a.terminalId);

describe("a project's open agents", () => {
  it("counts idle agents and leaves out shells, quit agents and ended terminals", () => {
    const targets = [
      target("idle"),
      target("shell", { agent: "" }),
      target("typed", { agent: "" }),
      target("quit", { ended: true }),
      target("dead"),
      target("pinned", { pinned: true }),
    ];
    const open = openAgentsOf(project({ statusEntries: [reports("typed")] }), targets, undefined, { dead: 0 });
    expect(ids(open)).toEqual(["idle", "typed", "pinned"]);
    expect(open[2].pinned).toBe(true);
  });

  it("knows which have reported: by their tab, a status or the computer they are on", () => {
    const targets = [target("silent"), target("tab", { reports: true }), target("status"), target("seen"), target("far")];
    const far: ProjectTab = { id: "far", key: "far", title: "far", cli: "claude", ended: false, pinned: false, reports: true };
    const from = project({ statusEntries: [reports("status")], seenEntries: [reports("seen")], tabs: [far] });
    const reporting = openAgentsOf(from, targets, undefined, {}).filter((a) => a.reports);
    expect(ids(reporting)).toEqual(["tab", "status", "seen", "far"]);
    const tabs = [far, { ...far, id: "old", reports: undefined }];
    expect(openAgentsOf(project({ tabs }), undefined, undefined, {}).map((a) => a.reports)).toEqual([true, false]);
  });

  it("knows which will start on something by themselves, open here, kept or on another computer", () => {
    const from = project({ scheduledPanes: ["loop"] });
    const scheduled = (agents: ReturnType<typeof openAgentsOf>) => ids(agents.filter((a) => a.scheduled));
    expect(scheduled(openAgentsOf(from, [target("loop"), target("plain")], undefined, {}))).toEqual(["loop"]);
    const kept = keptTerminalsFrom([{ id: "loop", label: "Loop", cli: "claude" }, { id: "plain", label: "Plain", cli: "claude" }], []);
    expect(scheduled(openAgentsOf(from, undefined, kept, {}))).toEqual(["loop"]);
    const tab = (id: string): ProjectTab => ({ id, key: id, title: id, cli: "claude", ended: false, pinned: false });
    expect(scheduled(openAgentsOf({ ...from, tabs: [tab("loop"), tab("plain")] }, undefined, undefined, {}))).toEqual(["loop"]);
  });

  it("reads a connected computer's tabs, without those that have no terminal", () => {
    const tab = (id: string | null, more: Partial<ProjectTab> = {}): ProjectTab => ({
      id,
      key: `${id}`,
      title: `${id}`,
      cli: "claude",
      ended: false,
      pinned: false,
      ...more,
    });
    const tabs = [tab("a"), tab(null, { pinned: true }), tab("b", { ended: true })];
    expect(ids(openAgentsOf(project({ tabs }), undefined, undefined, {}))).toEqual(["a"]);
  });

  it("counts what the terminal host kept for a project not opened since", () => {
    const kept = keptTerminalsFrom(
      [
        { id: "p-1", label: "p-1", cli: "" },
        { id: "p-2", label: "p-2", cli: "" },
        { id: "p-3", label: "p-3", cli: "" },
        { id: "p-4", label: "p-4", cli: "" },
      ],
      [
        { label: "Claude", sessionTitle: "Fix login", startCmd: "claude", keptId: "p-1", pinned: true, agentReports: true },
        { label: "Shell", keptId: "p-2" },
        { label: "Codex", startCmd: "codex", keptId: "p-3", agentEnded: true },
        { label: "Typed", resumeCmd: "claude --resume a", keptId: "p-4" },
        { label: "Gone", startCmd: "claude", keptId: "p-9" },
      ],
    );
    expect(openAgentsOf(project(), undefined, kept, {})).toEqual([
      { terminalId: "p-1", title: "Fix login", pinned: true, reports: true, scheduled: false },
      { terminalId: "p-4", title: "Typed", pinned: false, reports: false, scheduled: false },
    ]);
    const seen = project({ seenEntries: [reports("p-2"), reports("p-3")] });
    expect(ids(openAgentsOf(seen, undefined, kept, {}))).toEqual(["p-1", "p-2", "p-4"]);
  });

  it("takes the tabs' own word for a project open in another window", () => {
    const listing = [
      { id: "p-1", label: "Review", cli: "claude", agentEnded: false, pinned: true },
      { id: "p-2", label: "Old", cli: "claude", agentEnded: true },
    ];
    expect(openAgentsOf(project(), undefined, keptTerminalsFrom(listing, []), {})).toEqual([
      { terminalId: "p-1", title: "Review", pinned: true, reports: false, scheduled: false },
    ]);
  });
});

describe("what each open agent is doing", () => {
  const row = (terminalId: string, more: Partial<SidebarAgentRow>): SidebarAgentRow => ({
    key: terminalId,
    state: "idle",
    title: terminalId,
    provider: "Claude Code",
    terminalId,
    since: null,
    shared: [],
    holdsError: false,
    keys: [],
    ...more,
  });
  const agent = (terminalId: string, pinned = false, reports = true) => ({ terminalId, title: terminalId, pinned, reports, scheduled: false });

  it("closes only idle agents: none at work, asking, unread, in trouble or pinned", () => {
    const lines = openAgentLines(
      ["new", "seen", "busy", "asks", "unread", "broken"].map((id) => agent(id)).concat(agent("pin", true)),
      [
        row("seen", { state: "done", since: 1, until: 5, seenAt: 9 }),
        row("busy", { state: "working", since: 2 }),
        row("asks", { state: "needs-you", since: 3 }),
        row("unread", { state: "done", since: 1, until: 4 }),
        row("broken", { state: "error" }),
      ],
    );
    expect(lines.map((l) => l.word)).toEqual(["Idle", "Idle", "Working", "Needs you", "Done", "Problem", "Idle"]);
    expect(closableIdle(lines)).toEqual(["new", "seen"]);
  });

  it("calls none idle that never reported: it may be at work, or no agent at all", () => {
    const lines = openAgentLines([agent("hooks off", false, false), agent("pin", true, false)], [row("pin", { quiet: "idle" })]);
    expect(lines.map((l) => l.word)).toEqual(["No status", "No status"]);
    expect(closableIdle(lines)).toEqual([]);
  });

  it("calls none idle that will start on something by itself, but shows it working while it does", () => {
    const lines = openAgentLines(
      ["never ran", "looked at", "running"].map((id) => ({ ...agent(id), scheduled: true })),
      [row("looked at", { state: "done", seenAt: 9 }), row("running", { state: "working" })],
    );
    expect(lines.map((l) => l.word)).toEqual(["Scheduled", "Scheduled", "Working"]);
    expect(closableIdle(lines)).toEqual([]);
  });
});
