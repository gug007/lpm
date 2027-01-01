import { describe, expect, it } from "vitest";
import { startsAfterSetup, startWaits } from "./copySetup";
import type { ActionInfo } from "./types";

const actions = [{ name: "tests", label: "Run Tests", cmd: "pnpm test" }] as ActionInfo[];

describe("what starts once a copy is set up", () => {
  it("names the agent, the action or the command", () => {
    const said = (task: Parameters<typeof startsAfterSetup>[0][number]) => startsAfterSetup([task], actions);
    expect(said({ kind: "command", command: "codex", prompt: "Fix it" })).toBe("Codex starts when it's done");
    expect(said({ kind: "action", actionName: "tests" })).toBe("Run Tests starts when it's done");
    expect(said({ kind: "command", command: "make seed" })).toBe("make seed starts when it's done");
    expect(said({ kind: "fork", command: "claude", label: "Fix the tests" })).toBe("Fix the tests starts when it's done");
  });

  it("names all of them, and says nothing for none", () => {
    const both = startsAfterSetup([{ kind: "command", command: "claude" }, { kind: "action", actionName: "tests" }], actions);
    expect(both).toBe("Claude Code and Run Tests start when it's done");
    expect(startsAfterSetup([], actions)).toBeUndefined();
  });
});

it("keeps Start off only while nothing runs in the copy", () => {
  const setup = { command: "pnpm install", startedAt: 1 };
  expect(startWaits({ setup, running: false })).toBe("setup");
  expect(startWaits({ setup, running: true })).toBeNull();
  expect(startWaits({ running: false })).toBeNull();
});

it("keeps Start off while its folder is gone, whatever else holds it", () => {
  const setup = { command: "pnpm install", startedAt: 1 };
  expect(startWaits({ setup, running: false, folderGone: "~/Projects/auth" })).toBe("folder");
  expect(startWaits({ running: true, folderGone: "~/Projects/auth" })).toBeNull();
});
