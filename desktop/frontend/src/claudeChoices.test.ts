import { beforeEach, expect, it, vi } from "vitest";

type Choices = { model: string | null; effort: string | null; ultracode: boolean | null };
const mocks = vi.hoisted(() => ({ chosen: null as Choices | Error | null }));
vi.mock("../bridge/commands", () => ({
  ClaudeSessionChoices: async () => {
    if (mocks.chosen instanceof Error) throw mocks.chosen;
    return mocks.chosen;
  },
}));

import { withClaudeChoices } from "./claudeChoices";

const NONE: Choices = { model: null, effort: null, ultracode: null };
const ULTRA = `--settings '{"ultracode":true}'`;
const again = (cmd: string, chosen: Partial<Choices>) => {
  mocks.chosen = { ...NONE, ...chosen };
  return withClaudeChoices("app", "s1", cmd);
};

beforeEach(() => {
  mocks.chosen = null;
});

it("puts what was set in the session in place of what the tab was opened with", async () => {
  expect(await again("claude --resume s1 --model opus --effort high", { model: "sonnet", effort: "low" })).toBe(
    "claude --model sonnet --effort low --resume s1",
  );
  expect(await again("claude --resume s1 --effort high", { model: "claude-opus-5-5" })).toBe(
    "claude --model claude-opus-5-5 --resume s1 --effort high",
  );
});

// Whatever they run on, someone chose it outside the session.
it("changes no command of a session nobody changed", async () => {
  for (const cmd of [
    "claude --resume s1",
    "claude --resume s1 --model arn:aws:bedrock:eu-west-1:1:application-inference-profile/abc",
    "claude --resume s1 --model corp/opus-prod --effort high",
    "claude --resume s1 --model haiku",
    "claude --resume s1 --model 'opusplan[1m]'",
    `claude --resume s1 ${ULTRA}`,
  ]) {
    expect(await again(cmd, {})).toBe(cmd);
  }
});

it("changes nothing where the session can't be read", async () => {
  mocks.chosen = new Error("an SSH project");
  expect(await withClaudeChoices("app", "s1", "claude --resume s1 --effort high")).toBe("claude --resume s1 --effort high");
});

it("goes back to Auto by giving no level", async () => {
  expect(await again("claude --resume s1 --effort high --verbose", { effort: "auto" })).toBe("claude --resume s1 --verbose");
  expect(await again("claude --resume s1", { effort: "auto" })).toBe("claude --resume s1");
});

it("quotes a model the shell would read otherwise", async () => {
  expect(await again("claude --resume s1", { model: "opus[1m]" })).toBe("claude --model 'opus[1m]' --resume s1");
});

it("turns Ultracode on beside its level, and off", async () => {
  const on = await again("claude --resume s1 --effort high", { effort: "low", ultracode: true });
  expect(on).toBe(`claude --effort low ${ULTRA} --resume s1`);
  expect(await again(on, { effort: "low", ultracode: true })).toBe(on);
  expect(await again(on, { ultracode: false })).toBe("claude --effort low --resume s1");
});

it("leaves the command's own settings the only ones", async () => {
  const own = "claude --settings team.json --resume s1";
  expect(await again(own, { ultracode: true })).toBe(own);
});

it("leaves the older form of resuming alone", async () => {
  expect(await again("claude resume s1", { model: "opus" })).toBe("claude resume s1");
});
