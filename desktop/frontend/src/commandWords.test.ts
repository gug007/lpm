import { describe, expect, it } from "vitest";
import { withoutClaudeResume } from "./agentRelaunch";
import { commandWords } from "./commandWords";
import { buildForkLaunch } from "./forkSession";
import { withAgentSession } from "./hooks/terminals/agentSessionTab";
import { commandName } from "./tabCommand";

const resumed = (startCmd: string, provider: "claude" | "codex" | "opencode") =>
  withAgentSession({ id: "t1", label: "Terminal 1", startCmd }, { provider, sessionId: "s1" }).resumeCmd;

describe("commandWords", () => {
  it("splits at spaces, but not inside quotes, escapes or a substitution", () => {
    expect(commandWords("  npm  run\tdev ")).toEqual(["npm", "run", "dev"]);
    expect(commandWords(`A="x y" B='p q' C=r\\ s D=$(op read k) npm start`)).toEqual([
      `A="x y"`, `B='p q'`, "C=r\\ s", "D=$(op read k)", "npm", "start",
    ]);
    expect(commandWords(`A="say \\"hi you\\"" npm`)).toEqual([`A="say \\"hi you\\""`, "npm"]);
  });

  it("reads a quote nothing closes as a plain character", () => {
    expect(commandWords("claude don't stop")).toEqual(["claude", "don't", "stop"]);
  });

  it("finds no words in an empty command", () => {
    expect(commandWords(undefined)).toEqual([]);
    expect(commandWords("  ")).toEqual([]);
  });
});

describe("a launch command with a space in an env value", () => {
  it("keeps its environment when the tab resumes", () => {
    expect(resumed(`ANTHROPIC_CUSTOM_HEADERS="X-Team: web" claude`, "claude")).toBe(
      `ANTHROPIC_CUSTOM_HEADERS="X-Team: web" claude --resume s1`,
    );
    expect(resumed(`NODE_OPTIONS="--a --b" codex --model gpt-5`, "codex")).toBe(
      `NODE_OPTIONS="--a --b" codex resume s1`,
    );
    expect(resumed(`NODE_OPTIONS='--a --b' opencode`, "opencode")).toBe(
      `NODE_OPTIONS='--a --b' opencode --session s1`,
    );
  });

  it("can fork, and start over without its conversation", () => {
    const cmd = `ANTHROPIC_CUSTOM_HEADERS="X-Team: web" claude --resume s1`;
    expect(buildForkLaunch(cmd, "s2")?.cmd).toBe(`ANTHROPIC_CUSTOM_HEADERS="X-Team: web" claude --resume s2`);
    expect(withoutClaudeResume(cmd)).toBe(`ANTHROPIC_CUSTOM_HEADERS="X-Team: web" claude`);
  });

  it("names its tab after the program, not the value", () => {
    expect(commandName(`NODE_OPTIONS="--a --b" npm run dev`)).toBe("npm run dev");
    expect(commandName(`API_TOKEN="my secret" npm start`)).toBe("npm start");
  });
});
