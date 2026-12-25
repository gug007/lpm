import { describe, expect, it } from "vitest";
import type { ComposerValue } from "./composerValue";
import { newCopyDraft, type CopyDraft } from "./copyDrafts";
import {
  composerSeed,
  copiesPrompted,
  copyTasks,
  runAgent,
  samePrompt,
  standIn,
  standInNote,
  type RunChoice,
} from "./copyRuns";
import type { ActionInfo, CopyOverride } from "./types";

const action = (name: string, cmd: string) => ({ name, label: name, cmd }) as ActionInfo;
const actions = [
  action("codex", "codex --full-auto"),
  action("claude", "claude"),
  action("tests", "npm test"),
  action("fix", `claude --model opus "Fix the tests"`),
  action("sum", `git log | claude -p "Sum this up"`),
];
const text = (value: string): ComposerValue => ({ text: value, images: [], pending: false });
const run = (actionName: string): RunChoice => ({ mode: "action", actionName, command: "" });
const copy = (override: Partial<CopyOverride> | null = null): CopyDraft => ({
  ...newCopyDraft("shop"),
  override: override && { mode: "action", actionName: "claude", command: "", prompt: null, ...override },
});
const prompt = text("Fix the login redirect loop");

describe("runAgent", () => {
  it("knows the agent an action or command starts, and that others start none", () => {
    expect(runAgent(run("codex"), actions)).toBe("codex");
    expect(runAgent(run("tests"), actions)).toBeNull();
    expect(runAgent({ mode: "command", actionName: "codex", command: "npx claude" }, actions)).toBe("claude");
    expect(runAgent({ mode: "none", actionName: "codex", command: "claude" }, actions)).toBeNull();
  });

  it("leaves a prompt that can't replace the agent's own task to the tab's agent", () => {
    expect(runAgent(run("fix"), actions, "codex")).toBe("claude");
    expect(runAgent(run("sum"), actions, "codex")).toBe("codex");
    expect(runAgent(run("sum"), actions)).toBeNull();
    expect(runAgent(run("tests"), actions, "codex")).toBeNull();
  });
});

describe("standIn", () => {
  it("names the tab's agent only when it really starts in the run's place", () => {
    expect(standIn(run("sum"), prompt, actions, "claude")).toEqual({ agent: "claude", name: "Claude Code" });
    expect(standIn(run("sum"), text(" "), actions, "claude")).toBeNull();
    expect(standIn(run("sum"), prompt, actions, null)).toBeNull();
    expect(standIn(run("fix"), prompt, actions, "claude")).toBeNull();
    expect(standIn(run("tests"), prompt, actions, "claude")).toBeNull();
  });

  it("says why", () => {
    expect(standInNote(run("sum"), "Codex", actions, "each copy")).toBe(
      "sum can't take a prompt, so Codex starts on each copy instead.",
    );
    expect(standInNote({ mode: "command", actionName: "sum", command: "x" }, "Codex", actions, "this copy")).toBe(
      "This command can't take a prompt, so Codex starts on this copy instead.",
    );
  });
});

describe("copyTasks", () => {
  it("sends the shared prompt to a copy with its own agent until it has its own", () => {
    const copies = [copy(), copy({}), copy({ prompt: text("Only here") }), copy({ prompt: text("") })];
    expect(copyTasks(copies, run("codex"), prompt, actions, false)).toEqual([
      [{ kind: "action", actionName: "codex", prompt: prompt.text }],
      [{ kind: "action", actionName: "claude", prompt: prompt.text }],
      [{ kind: "action", actionName: "claude", prompt: "Only here" }],
      [{ kind: "action", actionName: "claude", prompt: undefined }],
    ]);
  });

  it("types no prompt into a run without an agent", () => {
    const copies = [
      copy({ actionName: "tests", prompt: text("left over") }),
      copy({ mode: "command", command: " npm run dev " }),
      copy({ mode: "none" }),
    ];
    expect(copyTasks(copies, run("codex"), prompt, actions, false)).toEqual([
      [{ kind: "action", actionName: "tests", prompt: undefined }],
      [{ kind: "command", command: "npm run dev", prompt: undefined }],
      [],
    ]);
  });

  it("starts the tab's agent for a prompt the action can't take, and the action without one", () => {
    const own = { kind: "action", actionName: "sum", prompt: undefined };
    const tasks = (value: ComposerValue, tabAgent: "codex" | null) =>
      copyTasks([copy()], run("sum"), value, actions, false, tabAgent)[0];
    expect(tasks(prompt, "codex")).toEqual([{ kind: "command", command: "codex", prompt: prompt.text }]);
    expect(tasks(prompt, null)).toEqual([own]);
    expect(tasks(text(" "), "codex")).toEqual([own]);
    expect(copyTasks([copy()], run("fix"), prompt, actions, false, "codex")[0]).toEqual([
      { kind: "action", actionName: "fix", prompt: prompt.text },
    ]);
  });

  it("starts copies on the shared run with the model picked for them", () => {
    const opus = { model: "opus", effort: "" };
    const [tasks] = copyTasks([{ ...copy(), model: opus }], run("claude"), prompt, actions, true);
    expect(tasks).toEqual([{ kind: "action", actionName: "claude", prompt: prompt.text, launchModel: opus }]);
  });
});

describe("copiesPrompted", () => {
  it("counts the copies that get the shared prompt", () => {
    const copies = [copy(), copy({}), copy({ prompt: text("Only here") }), copy({ actionName: "tests" })];
    expect(copiesPrompted(copies, run("codex"), actions)).toBe(2);
    expect(copiesPrompted(copies, run("tests"), actions)).toBe(1);
    expect(copiesPrompted([copy()], run("sum"), actions)).toBe(0);
    expect(copiesPrompted([copy()], run("sum"), actions, "claude")).toBe(1);
  });
});

describe("composerSeed", () => {
  it("makes one line of a prompt, and a part of its own of each picture", () => {
    expect(composerSeed(text("Fix it\n\nthen test"))).toBe("Fix it then test");
    expect(composerSeed(text("  "))).toBeUndefined();
    const images = [{ token: 2, path: "/tmp/shot.png" }];
    expect(composerSeed({ text: "Look at [Image #2] and\nfix", images, pending: false })).toEqual([
      "Look at",
      " /tmp/shot.png ",
      "and fix",
    ]);
  });
});

describe("samePrompt", () => {
  it("compares the text and the pictures behind it", () => {
    const shot = (path: string): ComposerValue => ({ text: "[Image #1]", images: [{ token: 1, path }], pending: false });
    expect(samePrompt(shot("/a.png"), shot("/a.png"))).toBe(true);
    expect(samePrompt(shot("/a.png"), shot("/b.png"))).toBe(false);
    expect(samePrompt(text("a"), text("b"))).toBe(false);
  });
});
