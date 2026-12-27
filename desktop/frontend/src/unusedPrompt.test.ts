import { describe, expect, it } from "vitest";
import type { ActionInfo } from "./types";
import { unusedPrompt } from "./unusedPrompt";

const piped = `git log | claude -p "Sum this up"`;
const action = (cmd: string, type = "terminal", label = "Sum up") =>
  ({ name: "sum", label, cmd, type }) as ActionInfo;
const said = `The prompt wasn't used: "Sum up" can't take one.`;

describe("unusedPrompt", () => {
  it("is quiet when the prompt is used or none was given", () => {
    expect(unusedPrompt({ prompt: "Go" }, action("claude"))).toBeNull();
    expect(unusedPrompt({ prompt: "y" }, action("./setup.sh"))).toBeNull();
    expect(unusedPrompt({ prompt: " " }, action(piped))).toBeNull();
    expect(unusedPrompt({}, action(piped))).toBeNull();
  });

  it("says so for an agent that can't be handed it, and what opens no terminal", () => {
    expect(unusedPrompt({ prompt: "Go" }, action(piped))).toBe(said);
    expect(unusedPrompt({ prompt: "Go" }, action("claude", "background"))).toBe(said);
    expect(unusedPrompt({ prompt: "Go", agentOnly: true }, action("npm test"))).toBe(said);
    expect(unusedPrompt({ prompt: ["Go", " /a.png "] }, { cmd: piped, type: "terminal" })).toBe(
      "The prompt wasn't used: the command can't take one.",
    );
  });
});
