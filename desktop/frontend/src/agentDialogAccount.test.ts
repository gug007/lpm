import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, type AgentDialog } from "./agentDialog";
import { CLAUDE_COPY_SESSION, CLAUDE_OTHER_ACCOUNT } from "./agentDialogAccount.fixtures";

const COLS = 100;
const UP = "\x1b[A";
const DOWN = "\x1b[B";

const picks = (dialog: AgentDialog) => dialog.options.map(({ key, label, selected }) => ({ key, label, selected }));

describe("Claude Code resuming a session another account started", () => {
  it("reads the account question from the panel edge down, each line about it apart", () => {
    const dialog = parseAgentDialog(CLAUDE_OTHER_ACCOUNT, COLS)!;
    expect(dialog.question).toBe("This session belongs to another account");
    expect(dialog.details).toEqual(["Started as another account", "Logged in as dev@example.com"]);
    expect(dialog.unnumbered).toBe(true);
    expect(picks(dialog)).toEqual([
      { key: "1", label: "Exit Claude Code", selected: true },
      { key: "2", label: "Change login", selected: false },
      { key: "3", label: "Copy to dev@example.com and continue", selected: false },
    ]);
    expect(answerKeys(dialog, dialog.options[2])).toBe(`${DOWN}${DOWN}\r`);
  });

  it("reads the copy it asks to confirm, its reason joined from the rows it wraps", () => {
    const dialog = parseAgentDialog(CLAUDE_COPY_SESSION, COLS)!;
    expect(dialog.question).toBe("Copy this session to dev@example.com?");
    expect(dialog.details).toEqual([
      "Continuing this conversation in a new account shares its history, including the files that Claude read, with that account.",
    ]);
    expect(picks(dialog)).toEqual([
      { key: "1", label: "Continue", selected: false },
      { key: "2", label: "Go Back", selected: true },
    ]);
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}\r`);
  });
});
