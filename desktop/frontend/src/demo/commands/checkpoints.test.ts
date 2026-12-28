import { describe, expect, it, vi } from "vitest";
import type { PromptItem } from "../../conversation/types";
import { demoConversation, recordPrompt, recordStep } from "../agents/transcript";
import { noteTerminalSession } from "../agents/turnFiles";
import { checkpointCommands } from "./checkpoints";
import { addProject, projectFromFolder } from "./state";

vi.mock("../ipc", () => ({ emitEvent: vi.fn() }));

const edit = (arg: string) => ({ kind: "tool" as const, label: "Edit", arg, result: "Added 2 lines, removed 1" });
const promptOf = (sessionId: string) => demoConversation(sessionId).find((item): item is PromptItem => item.kind === "prompt");

describe("undoing a demo agent's turn", () => {
  it("puts the turn's files back, and its Undo brings them back", () => {
    const p = addProject(projectFromFolder("undo-demo", "/demo/undo-demo"));
    p.files["src/a.ts"] = "after";
    p.git.changes = [
      { path: "src/a.ts", status: "modified", original: "before", modified: "after" },
      { path: "src/other.ts", status: "added", original: "", modified: "mine" },
    ];
    noteTerminalSession("undo-term", "undo-session");
    recordPrompt("undo-session", "Fix a");
    expect(promptOf("undo-session")?.checkpoint).toBeUndefined();
    recordStep("undo-session", edit("src/a.ts"));
    const checkpoint = promptOf("undo-session")?.checkpoint;
    expect(checkpoint).toBeTruthy();

    expect(checkpointCommands.agent_checkpoints({ projectName: "undo-demo", terminalId: "undo-term" })).toEqual([
      expect.objectContaining({ id: checkpoint, files: 1 }),
    ]);
    expect(checkpointCommands.agent_checkpoint_plan({ checkpoint })).toMatchObject({ files: 1, applies: true, covered: true });

    const done = checkpointCommands.agent_checkpoint_restore({ projectName: "undo-demo", terminalId: "undo-term", checkpoint, whole: false }) as {
      undo: string;
    };
    expect(p.files["src/a.ts"]).toBe("before");
    expect(p.git.changes.map((c) => c.path)).toEqual(["src/other.ts"]);
    expect(promptOf("undo-session")?.checkpoint).toBeUndefined();
    expect(promptOf("undo-session")?.undoneFiles).toEqual(["src/a.ts"]);
    expect(checkpointCommands.agent_checkpoints({ terminalId: "undo-term" })).toEqual([]);
    expect(() => checkpointCommands.agent_checkpoint_plan({ checkpoint })).toThrow("already back");

    checkpointCommands.agent_checkpoint_restore({ projectName: "undo-demo", terminalId: "undo-term", checkpoint: done.undo, whole: true });
    expect(p.files["src/a.ts"]).toBe("after");
    expect(p.git.changes.map((c) => c.path).sort()).toEqual(["src/a.ts", "src/other.ts"]);
    expect(promptOf("undo-session")?.checkpoint).toBe(checkpoint);
    expect(promptOf("undo-session")?.undoneFiles).toBeUndefined();
  });

  it("puts back what every later turn of the chat changed for a rewind", () => {
    const p = addProject(projectFromFolder("undo-since", "/demo/undo-since"));
    p.files = { "src/a.ts": "a2", "src/b.ts": "b2" };
    p.git.changes = [
      { path: "src/a.ts", status: "modified", original: "a1", modified: "a2" },
      { path: "src/b.ts", status: "modified", original: "b1", modified: "b2" },
    ];
    noteTerminalSession("since-term", "since-session");
    recordPrompt("since-session", "Fix a");
    recordStep("since-session", edit("src/a.ts"));
    const checkpoint = promptOf("since-session")?.checkpoint;
    recordPrompt("since-session", "Fix b");
    recordStep("since-session", edit("src/a.ts"));
    recordStep("since-session", edit("src/b.ts"));
    const asked = { projectName: "undo-since", terminalId: "since-term", checkpoint, since: true };
    expect(checkpointCommands.agent_checkpoint_plan(asked)).toMatchObject({ files: 2, since: true });
    checkpointCommands.agent_checkpoint_restore({ ...asked, whole: false });
    expect(p.files).toEqual({ "src/a.ts": "a1", "src/b.ts": "b1" });
    expect(checkpointCommands.agent_checkpoint_plan(asked)).toMatchObject({ files: 0 });
  });

  it("puts one file back alone, marked on the prompt, and leaves the turn the rest", () => {
    const p = addProject(projectFromFolder("undo-one", "/demo/undo-one"));
    p.files = { "src/a.ts": "a2", "src/b.ts": "b2" };
    p.git.changes = [
      { path: "src/a.ts", status: "modified", original: "a1", modified: "a2" },
      { path: "src/b.ts", status: "modified", original: "b1", modified: "b2" },
    ];
    noteTerminalSession("one-term", "one-session");
    recordPrompt("one-session", "Fix both");
    recordStep("one-session", { ...edit("src/a.ts"), result: "+2 -1" });
    recordStep("one-session", edit("src/b.ts"));
    const checkpoint = promptOf("one-session")?.checkpoint;
    const asked = { projectName: "undo-one", terminalId: "one-term", checkpoint };

    expect(checkpointCommands.agent_checkpoint_file_plan({ ...asked, path: "src/a.ts" })).toMatchObject({
      files: 1,
      list: [{ path: "src/a.ts", added: 2, removed: 1 }],
    });
    const done = checkpointCommands.agent_checkpoint_file_restore({ ...asked, path: "src/a.ts" }) as { undo: string };
    expect(p.files).toEqual({ "src/a.ts": "a1", "src/b.ts": "b2" });
    expect(promptOf("one-session")).toMatchObject({ checkpoint, undoneFiles: ["src/a.ts"] });
    expect(checkpointCommands.agent_checkpoint_plan({ checkpoint })).toMatchObject({ files: 1, list: [{ path: "src/b.ts" }] });

    checkpointCommands.agent_checkpoint_restore({ ...asked, checkpoint: done.undo, whole: true });
    expect(p.files["src/a.ts"]).toBe("a2");
    expect(promptOf("one-session")?.undoneFiles).toBeUndefined();
  });

  it("says when it no longer has the turn", () => {
    expect(() => checkpointCommands.agent_checkpoint_plan({ checkpoint: "cp-gone" })).toThrow("lpm no longer keeps");
  });
});
