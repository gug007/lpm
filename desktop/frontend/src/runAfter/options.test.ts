import { describe, expect, it } from "vitest";
import { STATUS_DONE, STATUS_RUNNING, STATUS_WAITING, type ActionInfo, type StatusEntry } from "../types";
import { choicesText } from "./choices";
import { agentWords, canRunAfter, ciOption, runAfterOptions, shortName } from "./options";
import { readAction, readAgent } from "./readings";

function entry(key: string, value: string, paneID: string): StatusEntry {
  return { key, value, paneID, priority: 0, timestamp: 1 };
}

const release: ActionInfo = {
  name: "release",
  label: "🚀 Release · v0.7.68 · 20h ago",
  cmd: "./scripts/release.sh {{bump}} {{channel}}",
  inputs: [
    {
      key: "bump",
      label: "What kind of release?",
      type: "radio",
      options: [
        { label: "Patch — bug fixes (v0.7.69)", value: "patch" },
        { label: "Minor — new features (v0.8.0)", value: "minor" },
      ],
    },
    { key: "channel", label: "Who gets it?", type: "radio", options: [{ label: "Stable — everyone", value: "stable" }] },
  ],
} as ActionInfo;

describe("ciOption", () => {
  const checks = (state: "pending" | "fail" | "pass") => [{ name: "build", workflow: "CI", state, url: "" }];
  it("offers CI while it runs, with how many are running", () => {
    const opt = ciOption({ branch: "main", pr: null, commit: { sha: "a", title: "", url: "", checks: checks("pending") }, checkedAt: 0 });
    expect(opt).toMatchObject({ on: "ciPassed", target: "main", label: "CI passes on main", chip: "after CI", now: "1 running", disabled: false });
  });
  it("offers it after a failure, and greys it out once passed", () => {
    expect(ciOption({ branch: "main", pr: null, commit: { sha: "a", title: "", url: "", checks: checks("fail") }, checkedAt: 0 })?.now).toBe("1 failed");
    expect(ciOption({ branch: "main", pr: null, commit: { sha: "a", title: "", url: "", checks: checks("pass") }, checkedAt: 0 })?.disabled).toBe(true);
  });
  it("offers nothing on a branch with no checks", () => {
    expect(ciOption({ branch: "main", pr: null, commit: null, checkedAt: 0 })).toBeNull();
  });
});

describe("runAfterOptions", () => {
  it("lists CI, agents at work and other actions running, in that order", () => {
    const options = runAfterOptions({
      project: {
        statusEntries: [
          entry("claude_code_a", STATUS_RUNNING, "pty-1"),
          entry("codex_pty-2", STATUS_WAITING, "pty-2"),
          entry("claude_code_b", STATUS_DONE, "pty-3"),
        ],
        actions: [release, { name: "mobile", label: "Mobile dev", cmd: "x" } as ActionInfo],
      },
      action: "release",
      ci: { branch: "main", pr: null, commit: { sha: "a", title: "", url: "", checks: [{ name: "b", workflow: "", state: "pending", url: "" }] }, checkedAt: 0 },
      tabTitles: { "pty-1": "Fix the login", "pty-2": "Codex" },
      runs: [
        { runId: "r1", action: "mobile", running: true, success: false, error: "" },
        { runId: "r2", action: "release", running: true, success: false, error: "" },
      ],
      now: 0,
    });
    expect(options.map((o) => [o.on, o.target, o.label, o.now])).toEqual([
      ["ciPassed", "main", "CI passes on main", "1 running"],
      ["agentFinished", "pty-1", "Claude finishes in Fix the login", "working"],
      ["agentFinished", "pty-2", "Codex finishes", "needs you"],
      ["actionFinished", "r1", "Mobile dev finishes", "running"],
    ]);
  });
});

describe("wording", () => {
  it("names a button without its live readings", () => {
    expect(shortName(release)).toBe("🚀 Release");
    expect(shortName({ name: "deploy", label: "Deploy", emoji: "📦" })).toBe("📦 Deploy");
  });
  it("names an agent with its tab unless the tab is only called after it", () => {
    expect(agentWords("Claude", "Claude 2")).toEqual({ label: "Claude finishes", chip: "after Claude" });
  });
  it("says the answers as the questions offered them", () => {
    expect(choicesText(release, { bump: "minor", channel: "stable" })).toBe("Minor, Stable");
  });
  it("offers Run after only on buttons whose click runs a command", () => {
    expect(canRunAfter(release)).toBe(true);
    expect(canRunAfter({ ...release, type: "app" })).toBe(false);
    expect(canRunAfter({ ...release, children: [release] })).toBe(false);
    expect(canRunAfter({ ...release, cmd: "" })).toBe(false);
  });
});

describe("readings", () => {
  it("runs once the agent finishes, keeps waiting while it works or asks", () => {
    const project = (value: string) => ({ statusEntries: [entry("claude_code_a", value, "pty-1")] });
    expect(readAgent(project(STATUS_RUNNING), "pty-1", true)).toEqual({ outcome: "wait", now: "working" });
    expect(readAgent(project(STATUS_WAITING), "pty-1", true)).toEqual({ outcome: "wait", now: "needs you" });
    expect(readAgent(project(STATUS_DONE), "pty-1", true)).toEqual({ outcome: "pass" });
    expect(readAgent({ statusEntries: [], seenEntries: [entry("claude_code_a", STATUS_DONE, "pty-1")] }, "pty-1", true)).toEqual({ outcome: "pass" });
  });
  it("stops when the agent's tab closes or it stops on a problem", () => {
    expect(readAgent({ statusEntries: [] }, "pty-1", false).outcome).toBe("fail");
    expect(readAgent({ statusEntries: [entry("claude_code_a", "Error", "pty-1")] }, "pty-1", true).outcome).toBe("fail");
  });
  it("waits on a project whose agents can't be read right now", () => {
    expect(readAgent(undefined, "pty-1", null)).toEqual({ outcome: "wait", now: "" });
  });
  it("goes by how the background run ended", () => {
    const run = { runId: "r", action: "mobile", running: false, success: false, error: "" };
    expect(readAction({ ...run, running: true }, "Mobile dev")).toEqual({ outcome: "wait", now: "running" });
    expect(readAction({ ...run, success: true }, "Mobile dev")).toEqual({ outcome: "pass" });
    expect(readAction({ ...run, error: "cancelled" }, "Mobile dev")).toEqual({ outcome: "fail", reason: "Mobile dev was stopped." });
    expect(readAction({ ...run, error: "exit status 1" }, "Mobile dev")).toEqual({ outcome: "fail", reason: "Mobile dev failed: exit status 1" });
    expect(readAction(undefined, "Mobile dev").outcome).toBe("fail");
  });
});
