import { describe, expect, it } from "vitest";
import { parseAgentDialog, type AgentDialog } from "./agentDialog";
import { CLAUDE_BASH, CLAUDE_TRUST, CLAUDE_WRITE } from "./agentDialog.fixtures";
import { CODEX_PUBLISH } from "./agentDialogCodex.fixtures";
import { CLAUDE_AUTO_MODE_APPROVAL } from "./agentDialogUnnumbered.fixtures";
import { askSummary } from "./askSummary";

const ask = (over: Partial<AgentDialog>): AgentDialog => ({
  question: "Do you want to proceed?",
  details: [],
  options: [],
  ...over,
});

describe("askSummary", () => {
  it("says a command is to run, what for, and the command alone", () => {
    expect(askSummary("Claude", parseAgentDialog(CLAUDE_BASH, 100)!)).toEqual({
      title: "Claude wants to run a command",
      purpose: "Write test string to out.txt",
      command: "echo lpm-dialog-test > out.txt",
      remarks: [],
    });
    expect(askSummary("Codex", parseAgentDialog(CODEX_PUBLISH, 80)!)).toEqual({
      title: "Codex wants to run a command",
      purpose: "Publish the storefront package?",
      command: "npm publish --access public --tag next",
      remarks: [],
    });
  });

  it("keeps where a command would run when that isn't this computer", () => {
    const details = ["Environment: staging", "Reason: Publish it?", "$ npm publish"];
    expect(askSummary("Codex", ask({ details })).purpose).toBe("Environment: staging\nPublish it?");
  });

  it("keeps a question that asks more than a yes", () => {
    const question = "Allow this command to use the network?";
    expect(askSummary("Claude", ask({ question, details: ["Bash command", "curl example.com"] }))).toMatchObject({
      title: question,
      command: "curl example.com",
    });
  });

  it("parts what the agent says about a command from the command", () => {
    const summary = askSummary("Claude", parseAgentDialog(CLAUDE_AUTO_MODE_APPROVAL, 80)!);
    expect(summary.command).toBe("npm run dev");
    expect(summary.purpose).toBe("Start the dev server");
    expect(summary.remarks.join(" ")).toContain("this one needs your approval");
    const bare = ask({ details: ["Bash command", "npm run dev", "It can't be checked"], remarks: ["It can't be checked"] });
    expect(askSummary("Claude", bare)).toMatchObject({ command: "npm run dev", remarks: ["It can't be checked"] });
  });

  it("names the file an edit changes, its folder and how much", () => {
    const summary = askSummary(
      "Claude",
      ask({
        question: "Do you want to make this edit to painted.js?",
        details: ["Edit file", "qa/lib/painted.js", "1 - const t = Date.now();", "1 + const t = performance.now();", "2 + await painted;"],
      }),
    );
    expect(summary).toMatchObject({
      title: "Claude wants to edit painted.js",
      path: "qa/lib/painted.js",
      folder: "qa/lib/",
      counts: { added: 2, removed: 1 },
    });
    expect(summary.code!.rows).toHaveLength(3);
  });

  it("says a new file is to write, with nothing to count", () => {
    const summary = askSummary("Claude", parseAgentDialog(CLAUDE_WRITE, 100)!);
    expect(summary.title).toBe("Claude wants to write notes.md");
    expect(summary.counts).toBeUndefined();
    expect(summary.folder).toBeUndefined();
  });

  it("leaves any other question and its words as the screen has them", () => {
    const summary = askSummary("Claude", parseAgentDialog(CLAUDE_TRUST, 100)!);
    expect(summary.title).toBe("Accessing workspace:");
    expect(summary.words).toContain("/Users/dev/projects/acme-platform");
    expect(askSummary("Claude", ask({ question: "Which color?" }))).toEqual({ title: "Which color?", words: undefined, remarks: [] });
  });
});
