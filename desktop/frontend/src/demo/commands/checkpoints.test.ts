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
    expect(checkpointCommands.agent_checkpoints({ terminalId: "undo-term" })).toEqual([]);

    checkpointCommands.agent_checkpoint_restore({ projectName: "undo-demo", terminalId: "undo-term", checkpoint: done.undo, whole: true });
    expect(p.files["src/a.ts"]).toBe("after");
    expect(p.git.changes.map((c) => c.path).sort()).toEqual(["src/a.ts", "src/other.ts"]);
    expect(promptOf("undo-session")?.checkpoint).toBe(checkpoint);
  });

  it("says when it no longer has the turn", () => {
    expect(() => checkpointCommands.agent_checkpoint_plan({ checkpoint: "cp-gone" })).toThrow("lpm no longer keeps");
  });
});
