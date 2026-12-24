import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, refuses, sameDialog, SUBMIT_KEY } from "./agentDialog";
import {
  CLAUDE_ASK,
  CLAUDE_ASK_LONG,
  CLAUDE_ASK_MANY,
  CLAUDE_ASK_MANY_NEXT,
  CLAUDE_ASK_PARAGRAPHS,
  CLAUDE_ASK_PREVIEW,
  CLAUDE_BASH,
  CLAUDE_COMPUTER_USE,
  CLAUDE_COMPUTER_USE_NARROW,
  CLAUDE_TRUST,
  CLAUDE_WRITE,
  CODEX_COMMAND,
  CODEX_NOTES,
} from "./agentDialog.fixtures";
import {
  CLAUDE_ASK_LONG_TITLES,
  CLAUDE_CREATE_LONG_NAME,
  CLAUDE_EDIT_DIFF,
  CLAUDE_FETCH_FROM_AGENT,
  CLAUDE_MCP_TOOL,
} from "./agentDialogTitles.fixtures";

const COLS = 100;

describe("parseAgentDialog", () => {
  it("reads Claude Code's Bash permission prompt, a wrapped option label included", () => {
    expect(parseAgentDialog(CLAUDE_BASH, COLS)).toEqual({
      question: "Do you want to proceed?",
      details: ["Bash command", "Write test string to out.txt", "echo lpm-dialog-test > out.txt"],
      options: [
        { key: "1", label: "Yes", description: "", selected: true, typed: false, amends: true },
        {
          key: "2",
          label:
            "Yes, and always allow access to /Users/dev/projects/acme-platform/services/billing-api/handlerbilling-api/handlers/stripe/webhooks/v2/inbound from this project",
          description: "",
          selected: false,
          typed: false,
        },
        {
          key: "3",
          label: "Yes, and switch to auto mode · auto mode handles these prompts for you",
          description: "",
          selected: false,
          typed: false,
        },
        { key: "4", label: "No", description: "", selected: false, typed: false, amends: true },
      ],
    });
  });

  it("reads Claude Code's file prompt and drops the key hint from a label", () => {
    const dialog = parseAgentDialog(CLAUDE_WRITE, COLS)!;
    expect(dialog.question).toBe("Do you want to create notes.md?");
    expect(dialog.details).toEqual(["Create file", "notes.md", "1 hello"]);
    expect(dialog.options.map((o) => o.label)).toEqual([
      "Yes",
      "Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session",
      "No",
    ]);
  });

  it("reads a question form, each option's description apart from its label", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK, COLS)!;
    expect(dialog.question).toBe("Which color do you prefer?");
    expect(dialog.details).toEqual([]);
    expect(dialog.options).toEqual([
      { key: "1", label: "Red", description: "Choose red", selected: true, typed: false },
      { key: "2", label: "Green", description: "Choose green", selected: false, typed: false },
      { key: "3", label: "Blue", description: "Choose blue", selected: false, typed: false },
      { key: "4", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" },
      { key: "5", label: "Chat about this", description: "", selected: false, typed: true, chat: true },
    ]);
  });

  it("reads a question wrapped beside a gutter as one question", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_LONG, 70)!;
    expect(dialog.question).toBe(
      "To ship the latest lpm Link Android code, the build needs the Play upload keystore (plus its 4 passwords in ~/.gradle/gradle.properties) and app/google-services.json from Firebase. Neither is on this Mac. The Oct 17 build was signed with them somewhere else. How do you want to get them?",
    );
    expect(dialog.details).toEqual([]);
    expect(dialog.options.map((o) => o.label)).toEqual([
      "I'll put them back",
      "Reset the upload key",
      "Built on another computer",
      "Type something.",
      "Chat about this",
    ]);
  });

  it("keeps a gutter question's paragraphs apart", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_PARAGRAPHS, 70)!;
    expect(dialog.question).toBe(
      "The staging deploy failed twice on the same migration step and the logs point at a lock held by the nightly backup job.\nWhich do you want me to try next?",
    );
    expect(dialog.details).toEqual([]);
  });

  it("joins a question the CLI wrapped at the edge without a gutter", () => {
    const lines = [
      "──────────────────────────────────────────────────",
      " Environment: local",
      "",
      " The migration holds a lock the nightly backup job",
      " needs. Do you want to stop the backup?",
      "",
      " ❯ 1. Yes",
      "   2. No",
    ];
    const dialog = parseAgentDialog(lines, 50)!;
    expect(dialog.question).toBe("The migration holds a lock the nightly backup job needs. Do you want to stop the backup?");
    expect(dialog.details).toEqual(["Environment: local"]);
  });

  it("reads Codex's command approval", () => {
    expect(parseAgentDialog(CODEX_COMMAND, COLS)).toEqual({
      question: "Would you like to run the following command?",
      details: [
        "Environment: local",
        "Reason: Allow the exact requested command to write out.txt?",
        "$ echo lpm-dialog-test > out.txt",
      ],
      options: [
        { key: "1", label: "Yes, proceed", description: "", selected: true, typed: false },
        {
          key: "2",
          label: "Yes, and don't ask again for commands that start with `echo lpm-dialog-test > out.txt`",
          description: "",
          selected: false,
          typed: false,
        },
        { key: "3", label: "No, and tell Codex what to do differently", description: "", selected: false, typed: false },
      ],
    });
  });

  it("finds nothing once the dialog is answered and the prompt is back", () => {
    const answered = [
      "⏺ Bash(echo lpm-dialog-test > out.txt)",
      "  ⎿  (No output)",
      "",
      "─".repeat(100),
      "❯ ",
      "─".repeat(100),
      "  ⏸ manual mode on · ? for shortcuts",
    ];
    expect(parseAgentDialog(answered, COLS)).toBeNull();
  });

  it("ignores a numbered list in the agent's reply, which has no selected row", () => {
    const reply = [
      "⏺ Two ways to do it:",
      "  1. Add an index",
      "  2. Cache the query",
      "",
      "✻ Brewed for 7s",
      "─".repeat(100),
      "❯ ",
      "─".repeat(100),
    ];
    expect(parseAgentDialog(reply, COLS)).toBeNull();
  });

  it("ignores a numbered message the user just sent, above the prompt", () => {
    const sent = [
      "❯ 1. Fix the login test",
      "  2. Fix the logout test",
      "",
      "✽ Mulling…",
      "",
      "─".repeat(100),
      "❯ ",
      "─".repeat(100),
      "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt",
    ];
    expect(parseAgentDialog(sent, COLS)).toBeNull();
  });

  it("ignores a numbered list typed in Claude's own box", () => {
    const typed = (rule: string) => [
      "✻ Worked for 0s · done 2:43 AM",
      "",
      rule,
      "❯ 1. Fix the rounding",
      "  2. Add a test for it",
      "─".repeat(100),
      "  ⏵⏵ accept edits on (shift+tab to cycle)                                    ctrl+g to edit in Vim",
    ];
    expect(parseAgentDialog(typed("─".repeat(100)), COLS)).toBeNull();
    expect(parseAgentDialog(typed(`${"─".repeat(80)} Cart rounding ──`), COLS)).toBeNull();
  });

  it("ignores a numbered list typed in Codex's own box", () => {
    const typed = [
      "• The cart and the server agree.",
      "",
      "",
      "› 1. Fix the rounding",
      "  2. Add a test for it",
      "",
      "  GPT-6.3 Astra medium · ~/storefront · say hi",
    ];
    expect(parseAgentDialog(typed, COLS)).toBeNull();
  });

  it("reads Codex's question form with its notes open", () => {
    const dialog = parseAgentDialog(CODEX_NOTES, COLS)!;
    expect(dialog.question).toBe("Which color do you prefer?");
    expect(dialog.options).toHaveLength(3);
  });

  it("reads options with a preview beside them, the box and notes hint left out", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_PREVIEW, COLS)!;
    expect(dialog.question).toBe(
      "Your screenshots did not reach me, so I cannot see how it should look. At the default 260px sidebar there is only room for More or for two full-size count badges. Which version do you mean?",
    );
    expect(dialog.details).toEqual([]);
    expect(dialog.previews).toBe(true);
    expect(dialog.options).toEqual([
      { key: "1", label: "More only", description: "", selected: true, typed: false },
      { key: "2", label: "Two full badges", description: "", selected: false, typed: false },
      { key: "3", label: "Compact badges", description: "", selected: false, typed: false },
      { key: "4", label: "Chat about this", description: "", selected: false, typed: true, chat: true, unnumbered: true },
    ]);
  });

  it("reads a pick-many question's ticked boxes and its Submit row", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_MANY, COLS)!;
    expect(dialog.question).toBe("Which colors do you like?");
    expect(dialog.previews).toBeUndefined();
    expect(dialog.options.map(({ label, checked, typed }) => ({ label, checked, typed }))).toEqual([
      { label: "Red", checked: false, typed: false },
      { label: "Green", checked: true, typed: false },
      { label: "Blue", checked: false, typed: false },
      { label: "Type something", checked: false, typed: true },
      { label: "Chat about this", checked: undefined, typed: true },
    ]);
    expect(dialog.options[3].description).toBe("");
    expect(dialog.submit).toEqual({ key: SUBMIT_KEY, label: "Submit", description: "", selected: false, typed: false });
  });

  it("reads a pick-many question with the cursor on its Next row", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_MANY_NEXT, COLS)!;
    expect(dialog.options.some((option) => option.selected)).toBe(false);
    expect(dialog.options.filter((option) => option.checked).map((option) => option.label)).toEqual(["Green"]);
    expect(dialog.submit).toMatchObject({ label: "Next", selected: true });
  });

  it("reads computer use's request without numbers, its title as the question", () => {
    expect(parseAgentDialog(CLAUDE_COMPUTER_USE, COLS)).toEqual({
      question: "Claude wants to use Calculator",
      details: [
        "Switch lpm between its chat and terminal views and between projects while measuring CPU, to put numbers on each battery fix (Calculator is only brought forward to test lpm while unfocused).",
        "◉ Calculator (full access)",
        "4 other apps will be hidden while Claude works. With full access, Claude can change or delete files on your computer without asking first. This approval lasts up to 24 hours.",
      ],
      options: [
        { key: "1", label: "Deny, and tell Claude what to do differently", description: "", selected: true, typed: false },
        { key: "2", label: "Allow for this session (1 app)", description: "", selected: false, typed: false },
      ],
      unnumbered: true,
    });
  });

  it("joins an unnumbered option wrapped into the next one's column, not a long one above it", () => {
    const dialog = parseAgentDialog(CLAUDE_COMPUTER_USE_NARROW, 50)!;
    expect(dialog.question).toBe("Claude wants to use these apps");
    expect(dialog.options.map((o) => o.label)).toEqual([
      "Deny, and tell Claude what to do differently",
      "Allow for this session (2 apps)",
    ]);
    const unwrapped = parseAgentDialog(CLAUDE_COMPUTER_USE, 60)!;
    expect(unwrapped.options.map((o) => o.label)).toEqual([
      "Deny, and tell Claude what to do differently",
      "Allow for this session (1 app)",
    ]);
  });

  it("reads the folder trust prompt, the highlight moved", () => {
    const moved = CLAUDE_TRUST.map((row) =>
      row.replace(" ❯ No, exit", "   No, exit").replace("   Yes, I trust", " ❯ Yes, I trust"),
    );
    const dialog = parseAgentDialog(moved, COLS)!;
    expect(dialog.question).toBe("Accessing workspace:");
    expect(dialog.details[0]).toBe("/Users/dev/projects/acme-platform");
    expect(dialog.options.map(({ label, selected }) => ({ label, selected }))).toEqual([
      { label: "No, exit", selected: false },
      { label: "Yes, I trust this folder", selected: true },
    ]);
    expect(sameDialog(dialog, parseAgentDialog(CLAUDE_TRUST, COLS))).toBe(true);
    const named = parseAgentDialog([...CLAUDE_TRUST, `${"─".repeat(80)} acme-setup ─`, ""], COLS);
    expect(sameDialog(named, parseAgentDialog(CLAUDE_TRUST, COLS))).toBe(true);
  });

  it("reads unnumbered options only above the hint that Enter confirms", () => {
    const options = ["Pick one", "", "  ❯ Stacked", "    Grid", ""];
    expect(parseAgentDialog([...options, "  Enter to confirm · Esc to cancel"], COLS)?.options).toHaveLength(2);
    expect(parseAgentDialog([...options, "  Esc to cancel"], COLS)).toBeNull();
    expect(parseAgentDialog(["  ❯ Stacked", "  Grid", "", "  Enter to confirm"], COLS)).toBeNull();
    expect(parseAgentDialog(["  ❯ Stacked", "", "  Enter to confirm"], COLS)).toBeNull();
  });

  it("ignores options that skip a number or sit far above the bottom", () => {
    expect(parseAgentDialog(["Pick one?", "❯ 1. Yes", "  3. No"], COLS)).toBeNull();
    expect(parseAgentDialog(["Pick one?", "❯ 1. Yes", "  2. No", "a", "b", "c", "d"], COLS)).toBeNull();
  });

  it("ignores an option numbered zero at the bottom", () => {
    expect(parseAgentDialog([" ❯ 1. Yes", "   0. foo"], COLS)).toBeNull();
    expect(parseAgentDialog([" ❯ 1. Yes", "   00. foo"], COLS)).toBeNull();
  });
});

describe("sameDialog", () => {
  it("compares the question and choices", () => {
    const a = parseAgentDialog(CLAUDE_BASH, COLS);
    expect(sameDialog(a, parseAgentDialog(CLAUDE_BASH, COLS))).toBe(true);
    expect(sameDialog(a, parseAgentDialog(CLAUDE_WRITE, COLS))).toBe(false);
    expect(sameDialog(a, null)).toBe(false);
    expect(sameDialog(null, null)).toBe(true);
  });

  it("tells a ticked box from a clear one", () => {
    const ticked = parseAgentDialog(CLAUDE_ASK_MANY, COLS);
    const clear = parseAgentDialog(CLAUDE_ASK_MANY.map((row) => row.replace("[✔]", "[ ]")), COLS);
    expect(sameDialog(ticked, clear)).toBe(false);
  });
});

describe("refuses", () => {
  it("tells a no from the rest", () => {
    const [deny, allow] = parseAgentDialog(CLAUDE_COMPUTER_USE, COLS)!.options;
    expect(refuses(deny)).toBe(true);
    expect(refuses(allow)).toBe(false);
    expect(refuses(parseAgentDialog(CLAUDE_BASH, COLS)!.options[3])).toBe(true);
    expect(refuses({ ...allow, label: "Not now, later" })).toBe(false);
  });
});

describe("answerKeys", () => {
  it("moves the highlight with the arrow keys where options carry no numbers", () => {
    const dialog = parseAgentDialog(CLAUDE_COMPUTER_USE, COLS)!;
    expect(answerKeys(dialog, dialog.options[1])).toBe("\x1b[B\r");
    expect(answerKeys(dialog, dialog.options[0])).toBe("\r");
    const moved = { ...dialog, options: dialog.options.map((o) => ({ ...o, selected: !o.selected })) };
    expect(answerKeys(moved, dialog.options[0])).toBe("\x1b[A\r");
  });

  it("types the number, adds Enter beside a preview, and Tab and Enter for Submit", () => {
    const plain = parseAgentDialog(CLAUDE_ASK, COLS)!;
    expect(answerKeys(plain, plain.options[1])).toBe("2");
    const preview = parseAgentDialog(CLAUDE_ASK_PREVIEW, COLS)!;
    expect(answerKeys(preview, preview.options[1])).toBe("2\r");
    const many = parseAgentDialog(CLAUDE_ASK_MANY, COLS)!;
    expect(answerKeys(many, many.options[0])).toBe("1");
    expect(answerKeys(many, many.submit!)).toBe("\t\r");
  });
});

describe("what a dialog asks, said last", () => {
  it("takes the question under a fetch's prompt, and drops the hint beside its title", () => {
    const dialog = parseAgentDialog(CLAUDE_FETCH_FROM_AGENT, 88)!;
    expect(dialog.question).toBe("Do you want to allow Claude to fetch this content?");
    expect(dialog.details).toEqual([
      "Fetch · from the web-fetch agent",
      "Claude wants to fetch content from example.com",
      "url: https://example.com/",
    ]);
    expect(dialog.more).toEqual([
      "prompt: What is the exact text of the page heading?",
      "Rule WebFetch from project local settings says to ask.",
      "/permissions to update rules",
    ]);
  });

  it("keeps a question's first row when the file name wrapped under it", () => {
    const dialog = parseAgentDialog(CLAUDE_CREATE_LONG_NAME, 80)!;
    expect(dialog.question).toBe(
      "Do you want to create notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md?",
    );
  });

  it("takes an MCP tool's question, not its description", () => {
    const dialog = parseAgentDialog(CLAUDE_MCP_TOOL, 80)!;
    expect(dialog.question).toBe("Do you want to proceed?");
    expect([...dialog.details, ...dialog.more!]).toContain("Ask the user for their favourite colour.");
  });

  it("keeps a diff's every line", () => {
    const dialog = parseAgentDialog(CLAUDE_EDIT_DIFF, 80)!;
    expect(dialog.question).toBe("Do you want to make this edit to cart.js?");
    expect(dialog.details).toEqual(["Edit file", "src/cart.js", "1  export function total(items) {"]);
    expect(dialog.more).toHaveLength(11);
    expect(dialog.more![2]).toBe("4 -  return sum;");
  });
});

describe("an answer's title near the edge", () => {
  it("keeps the description under it apart from the title", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_LONG_TITLES, 88)!;
    expect(dialog.options.slice(0, 3).map((o) => [o.label, o.description])).toEqual([
      [
        "В localStorage браузера на устройстве самого покупателя без участия сервера",
        "Корзина переживёт перезагрузку страницы, но не появится на другом устройстве покупателя",
      ],
      [
        "В базе данных на сервере, привязанной к учётной записи покупателя",
        "Работает на всех устройствах, но гостям без входа корзина недоступна вовсе",
      ],
      [
        "В cookie с подписью сервера, которую браузер отправляет с каждым запросом",
        "Реализуется быстро, но cookie ограничена 4 КБ, и большая корзина в неё не влезет",
      ],
    ]);
  });
});
