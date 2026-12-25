import { expect, it } from "vitest";
import type { AgentDialog } from "./agentDialog";
import { dialogAbout } from "./agentDialogAbout";

const about = (details: string[], more?: string[]) => dialogAbout({ question: "", details, more, options: [] } as AgentDialog);

it("tells Claude Code's command from its title and description", () => {
  expect(about(["Bash command", "Clears the old build", "rm -rf dist \\", "  && npm run build"], ["  && git push -f"])).toEqual({
    why: ["Bash command", "Clears the old build"],
    what: ["rm -rf dist \\", "  && npm run build", "  && git push -f"],
  });
  expect(about(["Bash command", "make train"])).toEqual({ why: ["Bash command"], what: ["make train"] });
});

it("tells Codex's command from its reason", () => {
  expect(about(["Environment: local", "Reason: Publish it?", "$ npm publish", "--tag next"])).toEqual({
    why: ["Environment: local", "Reason: Publish it?"],
    what: ["$ npm publish", "--tag next"],
  });
});

it("takes anything else as what it's about", () => {
  expect(about(["Create file", "notes.md", "1 hello"])).toEqual({ why: [], what: ["Create file", "notes.md", "1 hello"] });
  expect(about([])).toEqual({ why: [], what: [] });
});
