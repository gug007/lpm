import { expect, it } from "vitest";
import type { AgentDialog } from "./agentDialog";
import { commandPurpose, dialogAbout } from "./agentDialogAbout";

const about = (details: string[], more?: string[]) => dialogAbout({ question: "", details, more, options: [] } as AgentDialog);

it("tells Claude Code's command from its title and description", () => {
  expect(about(["Bash command", "Clears the old build", "rm -rf dist \\", "  && npm run build"], ["  && git push -f"])).toEqual({
    why: ["Clears the old build"],
    what: ["rm -rf dist \\", "  && npm run build", "  && git push -f"],
  });
  expect(about(["Bash command", "make train"])).toEqual({ why: [], what: ["make train"] });
});

it("tells Codex's command from its reason", () => {
  expect(about(["Environment: local", "Reason: Publish it?", "$ npm publish", "--tag next"])).toEqual({
    why: ["Environment: local", "Reason: Publish it?"],
    what: ["$ npm publish", "--tag next"],
  });
});

it("says what a command is for, only when the agent does", () => {
  const purpose = (details: string[]) => commandPurpose({ question: "", details, options: [] } as AgentDialog);
  expect(purpose(["Bash command", "Clears the old build", "rm -rf dist"])).toBe("Clears the old build");
  expect(purpose(["Bash command", "make train"])).toBeNull();
  expect(purpose(["Environment: local", "Reason: Publish it?", "$ npm publish"])).toBe("Publish it?");
  expect(purpose(["Environment: local", "$ npm publish"])).toBeNull();
  expect(purpose(["Fetch", "Claude wants to fetch content from example.com"])).toBeNull();
});

it("takes anything else as what it's about", () => {
  expect(about(["Create file", "notes.md", "1 hello"])).toEqual({ why: [], what: ["Create file", "notes.md", "1 hello"] });
  expect(about([])).toEqual({ why: [], what: [] });
});
