import { beforeEach, describe, expect, it, vi } from "vitest";

const unsaved = vi.hoisted(() => ({ answer: false as boolean | Error, asked: [] as string[][] }));

vi.mock("../bridge/commands", () => ({
  ClaudeConversationUnsaved: async (project: string, session: string) => {
    unsaved.asked.push([project, session]);
    if (unsaved.answer instanceof Error) throw unsaved.answer;
    return unsaved.answer;
  },
}));

import { agentRelaunchCmd, withoutClaudeResume } from "./agentRelaunch";

const ID = "46c3a957-0164-496f-b560-73f080780ca7";

beforeEach(() => {
  unsaved.answer = false;
  unsaved.asked = [];
});

describe("withoutClaudeResume", () => {
  it("keeps every option but the conversation", () => {
    expect(withoutClaudeResume(`claude --resume ${ID} --permission-mode auto`)).toBe("claude --permission-mode auto");
    expect(withoutClaudeResume(`FOO=1 claude --model opus --resume ${ID}`)).toBe("FOO=1 claude --model opus");
    expect(withoutClaudeResume(`claude resume ${ID} --verbose`)).toBe("claude --verbose");
  });

  it("leaves other commands alone", () => {
    expect(withoutClaudeResume("claude --permission-mode auto")).toBe("claude --permission-mode auto");
    expect(withoutClaudeResume(`codex resume ${ID}`)).toBe(`codex resume ${ID}`);
  });
});

describe("agentRelaunchCmd", () => {
  it("resumes a conversation Claude saved", async () => {
    const cmd = `claude --resume ${ID} --permission-mode auto`;
    expect(await agentRelaunchCmd("app", cmd)).toBe(cmd);
    expect(unsaved.asked).toEqual([["app", ID]]);
  });

  it("starts anew where Claude never saved the conversation", async () => {
    unsaved.answer = true;
    expect(await agentRelaunchCmd("app", `claude --resume ${ID} --permission-mode auto`)).toBe(
      "claude --permission-mode auto",
    );
  });

  it("resumes as before when the answer can't be had", async () => {
    unsaved.answer = new Error("unknown command");
    const cmd = `claude --resume ${ID}`;
    expect(await agentRelaunchCmd("app", cmd)).toBe(cmd);
  });

  it("asks nothing about a command that resumes no Claude conversation", async () => {
    expect(await agentRelaunchCmd("app", "npm run dev")).toBe("npm run dev");
    expect(await agentRelaunchCmd("app", `claude --resume ${ID} --fork-session`)).toBe(
      `claude --resume ${ID} --fork-session`,
    );
    expect(await agentRelaunchCmd("app", undefined)).toBeUndefined();
    expect(unsaved.asked).toEqual([]);
  });
});
