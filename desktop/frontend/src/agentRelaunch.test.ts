import { beforeEach, describe, expect, it, vi } from "vitest";

const unsaved = vi.hoisted(() => ({ answer: false as boolean | Error, asked: [] as string[][] }));
const session = vi.hoisted(() => ({ chosen: null as unknown }));
const source = vi.hoisted(() => ({ gone: false, copied: [] as string[][] }));

vi.mock("../bridge/commands", () => ({
  ClaudeSessionChoices: async () => session.chosen,
  ClaudeConversationUnsaved: async (project: string, session: string) => {
    unsaved.asked.push([project, session]);
    if (unsaved.answer instanceof Error) throw unsaved.answer;
    return unsaved.answer;
  },
  CopyClaudeSessionForFork: async (...args: string[]) => {
    if (source.gone) throw new Error("no saved conversation yet");
    source.copied.push(args);
    return false;
  },
}));

import { agentRelaunchCmd, withoutClaudeResume } from "./agentRelaunch";

const ID = "46c3a957-0164-496f-b560-73f080780ca7";

beforeEach(() => {
  unsaved.answer = false;
  unsaved.asked = [];
  source.gone = false;
  source.copied = [];
  session.chosen = null;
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

  it("brings it back on the model and level set in it", async () => {
    session.chosen = { model: "sonnet", effort: "low", ultracode: null };
    const cmd = `claude --resume ${ID} --effort high`;
    expect(await agentRelaunchCmd("app", cmd)).toBe(`claude --model sonnet --effort low --resume ${ID}`);
    unsaved.answer = true;
    expect(await agentRelaunchCmd("app", cmd)).toBe("claude --model sonnet --effort low");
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

  describe("for a fork", () => {
    const resume = `claude --resume ${ID} --permission-mode plan`;
    const fork = `claude --resume from-id --permission-mode plan --fork-session --session-id ${ID}`;

    it("makes one nobody has written in again", async () => {
      unsaved.answer = true;
      expect(await agentRelaunchCmd("app", resume, fork)).toBe(fork);
      expect(source.copied).toEqual([["app", "app", "from-id"]]);
    });

    it("resumes one Claude has saved", async () => {
      expect(await agentRelaunchCmd("app", resume, fork)).toBe(resume);
      expect(source.copied).toEqual([]);
    });

    it("starts anew when the conversation it came from is gone", async () => {
      unsaved.answer = true;
      source.gone = true;
      expect(await agentRelaunchCmd("app", resume, fork)).toBe("claude --permission-mode plan");
    });

    it("starts anew in a tab that has moved on from the fork", async () => {
      unsaved.answer = true;
      const next = "claude --resume next-id";
      expect(await agentRelaunchCmd("app", next, fork)).toBe("claude");
      expect(source.copied).toEqual([]);
    });
  });
});
