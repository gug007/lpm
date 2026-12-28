import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, type AgentDialog } from "./agentDialog";
import { amendBox, inputWrites } from "./agentDialogInput";
import {
  CLAUDE_AUTO_MODE_APPROVAL,
  CLAUDE_AUTO_MODE_APPROVAL_BOX,
  CLAUDE_AUTO_MODE_NOTICE,
  CLAUDE_NEW_MCP_SERVERS,
  CLAUDE_PLANNING_QUESTION,
  CLAUDE_STATEMENT_QUESTION,
} from "./agentDialogUnnumbered.fixtures";

const UP = "\x1b[A";
const DOWN = "\x1b[B";
const read = (lines: string[]) => parseAgentDialog(lines, 80)!;
const labels = (dialog: AgentDialog) => dialog.options.map((option) => option.label);

describe("the new MCP servers of a project", () => {
  it("is a list to tick, over the row that goes on with it", () => {
    const dialog = read(CLAUDE_NEW_MCP_SERVERS);
    expect(dialog.question).toBe("2 new MCP servers found in this project");
    expect(dialog.details[0]).toBe("Select any you wish to enable.");
    expect(dialog.options).toMatchObject([
      { label: "inventory", checked: true, selected: true },
      { label: "payments", checked: true, selected: false },
    ]);
    expect(dialog.submit).toMatchObject({ label: "Enable selected", selected: false });
  });

  it("ticks with Space and goes on with Enter, from wherever the highlight is", () => {
    const dialog = read(CLAUDE_NEW_MCP_SERVERS);
    expect(answerKeys(dialog, dialog.options[0])).toBe(" ");
    expect(answerKeys(dialog, dialog.options[1])).toBe(`${DOWN} `);
    expect(answerKeys(dialog, dialog.submit!)).toBe(`${DOWN}${DOWN}\r`);

    const onGo = read(
      CLAUDE_NEW_MCP_SERVERS.map((line) =>
        line.replace("❯ [✔] inventory", "  [ ] inventory").replace("       Enable selected", "  ❯    Enable selected"),
      ),
    );
    expect(onGo.options[0]).toMatchObject({ checked: false, selected: false });
    expect(answerKeys(onGo, onGo.options[0])).toBe(`${UP}${UP} `);
    expect(answerKeys(onGo, onGo.submit!)).toBe("\r");
  });
});

describe("paragraphs beside a gutter", () => {
  it("stay apart where a lone gutter is between them", () => {
    const dialog = read([
      "─".repeat(80),
      "  Claude wants to use Calculator",
      "",
      "   │ Add up the invoices from March, and write the total down where the report",
      "   │ expects it.",
      "   │",
      "   │ Then close the window.",
      "",
      "   ❯ Deny, and tell Claude what to do differently (esc)",
      "     Allow for this session (1 app)",
      "",
      "  Enter to confirm · Esc to cancel",
    ]);
    expect(dialog.question).toBe("Claude wants to use Calculator");
    expect(dialog.details).toEqual([
      "Add up the invoices from March, and write the total down where the report expects it.",
      "Then close the window.",
    ]);
  });
});

describe("auto mode", () => {
  it("puts the keys of its notice as answers, and all it says", () => {
    const dialog = read(CLAUDE_AUTO_MODE_NOTICE);
    expect(dialog.notice).toBe(true);
    expect(dialog.question).toBe("Auto mode can't check actions in this session");
    expect([...dialog.details, ...(dialog.more ?? [])]).toHaveLength(4);
    expect(dialog.details[1]).toBe("You can stay in auto mode and approve each action that needs the check yourself.");
    expect(labels(dialog)).toEqual(["Stay in auto mode", "Leave for accept edits mode and stop", "Cancel"]);
    expect(dialog.options.map((option) => answerKeys(dialog, option))).toEqual(["\r", "\x1b[Z", "\x1b"]);
  });

  it("asks to approve what it couldn't check, the no first", () => {
    const dialog = read(CLAUDE_AUTO_MODE_APPROVAL);
    expect(dialog.question).toBe("Do you want to proceed?");
    expect(dialog.details).toContain("npm run dev");
    expect(dialog.options).toMatchObject([
      { label: "No", selected: true, amends: true },
      { label: "Yes", selected: false, amends: true },
    ]);
    const [no, yes] = dialog.options;
    expect(answerKeys(dialog, no)).toBe("\r");
    expect(answerKeys(dialog, yes)).toBe(`${DOWN}\r`);
    expect(inputWrites(dialog, amendBox(yes, "Claude"), "be quick")).toEqual([DOWN, "\t", "\x1b[200~be quick\x1b[201~", "\r"]);
  });

  it("writes in the box Tab opened on its answer", () => {
    const dialog = read(CLAUDE_AUTO_MODE_APPROVAL_BOX);
    expect(dialog.options[1]).toMatchObject({ input: true, text: "", selected: true });
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}\r`);

    const onNo = CLAUDE_AUTO_MODE_APPROVAL_BOX.map((line) =>
      line.replace("   No", " ❯ No, and tell Claude what to do differently").replace(" ❯ Yes, and tell Claude what to do next", "   Yes"),
    );
    expect(read(onNo).options[0]).toMatchObject({ input: true, text: "", selected: true });
  });

  it("takes neither Claude's own prompt nor a command's output for an answer", () => {
    expect(parseAgentDialog(["Do you want to proceed?", "❯ No", "  Yes", "", "esc to cancel"], 80)).toBeNull();
    expect(parseAgentDialog([" Files:", " ❯ one", "   two", "", " esc to cancel"], 80)).toBeNull();
  });
});

describe("a question under its tabs", () => {
  it("leaves out where the plan goes", () => {
    const dialog = read(CLAUDE_PLANNING_QUESTION);
    expect(dialog.question).toBe("Which database should the API use?");
    expect(dialog.details).toEqual([]);
    expect(dialog.options).toHaveLength(4);
  });

  it("is a question without a question mark too", () => {
    const dialog = read(CLAUDE_STATEMENT_QUESTION);
    expect(dialog.question).toBe("Pick the colour for the new button");
    expect(dialog.details).toEqual([]);
  });
});
