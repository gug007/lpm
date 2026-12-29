import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerKeys, parseAgentDialog, type AgentDialog } from "./agentDialog";
import { amendBox } from "./agentDialogInput";
import { emptyOwnAnswer, writeAnswer, type AskedIn } from "./agentDialogWrite";

vi.mock("./components/InteractivePane", () => ({ interactiveSessions: new Map() }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const PASTED = /^\x1b\[200~([\s\S]*)\x1b\[201~$/;
const ASK = (own: string) => [
  "─".repeat(80),
  "  Ask · Color",
  "",
  "  Which color should the logo be?",
  "",
  "    1. Red",
  "       Bold and loud",
  "    2. Blue",
  "       Calm",
  `  ❯ 3. ${own || "Type something else"}`,
  "",
  "  ↑/↓ to navigate · enter to select · esc to cancel",
];
const NEXT = ASK("").map((row) => row.replace("Which color should the logo be?", "Which size?"));
// As Claude Code 2.1.358 drew it 20 rows tall: it folds the top away as the words take rows.
const LONG_ASK = (own: string) => [
  ...(own ? [] : ["─".repeat(80), "  Ask · Run", "", "  │ The migration locks the orders table while it copies it, and checkout"]),
  ...(own ? [] : ["  │ writes to that table all the time, so I need to know how you want it done."]),
  "  │ How should I run it against production?",
  "    1. Online",
  "       Checkout stays up.",
  "    2. At night",
  "       Locks the table.",
  `  ❯ 3. ${own || "Type something else"}`,
  ...(own ? [" ↑ 5 more lines"] : []),
  "  ↑/↓ to navigate · enter to submit · ctrl+g to edit in Vim · esc to cancel",
];
const ALLOW = (open: string | null) => [
  " Do you want to proceed?",
  ` ❯ 1. Yes${open === null ? "" : `, ${open || "and tell Claude what to do next"}`}`,
  "   2. No",
  "",
  open === null ? " Tab to amend · Esc to cancel" : " esc to cancel",
];

// One of Claude's prompts for a command: they all ask the same thing.
const RUNS = (run: string, asks: string[]) => ["─".repeat(80), " Bash command", ` ${run}`, "╌".repeat(80), ...asks];
const COMMAND = (run: string, open: string | null) => RUNS(run, ALLOW(open));
const AGAIN = "Yes, and don't ask again for these commands";
// The same with `yeses` over its no, whose box may be open.
const REFUSE = (run: string, yeses: string[], open: string | null) =>
  RUNS(run, [
    " Do you want to proceed?",
    ...yeses.map((yes, i) => ` ${open === null && i === 0 ? "❯" : " "} ${i + 1}. ${yes}`),
    ` ${open === null ? " " : "❯"} ${yeses.length + 1}. No${open === null ? "" : `, ${open || "and tell Claude what to do differently"}`}`,
    "",
    open === null ? " Tab to amend · Esc to cancel" : " esc to cancel",
  ]);

/** A terminal that takes `lag` ms to draw what each key did. */
class Agent implements AskedIn {
  typed: string[] = [];
  drawnAt = 0;
  held = "";
  swallows = 0;
  constructor(
    public screen: string[],
    private act: (key: string, agent: Agent) => string[] | null,
    public lag = 50,
  ) {}
  read = () => parseAgentDialog(this.screen, 80);
  rows = () => this.screen;
  drewAt = () => this.drawnAt;
  type = async (key: string) => {
    this.typed.push(key);
    setTimeout(() => {
      const next = this.act(key, this);
      if (!next) return;
      this.screen = next;
      this.drawnAt = Date.now();
    }, this.lag);
  };
}

const question = (key: string, agent: Agent): string[] | null => {
  if (key === "\r") {
    if (agent.swallows-- > 0) return ASK(agent.held);
    return NEXT;
  }
  if (key.startsWith("\x15")) agent.held = "";
  const pasted = PASTED.exec(key);
  if (pasted) agent.held = pasted[1].replaceAll("\r", " ");
  return ASK(agent.held);
};

const own = (dialog: AgentDialog) => dialog.options.find((option) => option.input)!;
const WORDS = "a warm green, like the leaves in the old photo";

async function write(agent: Agent, text = WORDS, option = own(agent.read()!)) {
  const sent: number[] = [];
  let result: string | undefined;
  void writeAnswer(agent, agent.read()!, option, text, false, () => sent.push(Date.now())).then((r) => (result = r));
  await vi.advanceTimersByTimeAsync(6000);
  return { result, sent: sent.length };
}
const enters = (agent: Agent) => agent.typed.filter((key) => key === "\r").length;

describe("an answer written in a question's box", () => {
  it("is sent once the box shows it, however long the agent takes", async () => {
    const agent = new Agent(ASK(""), question, 700);
    const shownAt: string[] = [];
    const type = agent.type;
    agent.type = (key) => {
      if (key === "\r") shownAt.push(agent.held);
      return type(key);
    };
    expect(await write(agent)).toEqual({ result: "sent", sent: 1 });
    expect(shownAt).toEqual([WORDS]);
    expect(enters(agent)).toBe(1);
  });

  it("is sent once more when the question stays up with it", async () => {
    const agent = new Agent(ASK(""), question);
    agent.swallows = 1;
    expect((await write(agent)).result).toBe("sent");
    expect(enters(agent)).toBe(2);
  });

  it("isn't sent twice to an agent too busy to have read it", async () => {
    const agent = new Agent(ASK(""), question);
    const type = agent.type;
    agent.type = (key) => {
      if (key === "\r") agent.lag = 3000;
      return type(key);
    };
    expect((await write(agent)).result).toBe("sent");
    expect(enters(agent)).toBe(1);
  });

  it("isn't sent to a question that came up meanwhile", async () => {
    const agent = new Agent(ASK(""), (key) => (PASTED.test(key) ? NEXT.map((row) => row.replace("Type something else", "Other")) : null));
    expect((await write(agent)).result).toBe("changed");
    expect(enters(agent)).toBe(0);
  });

  it("is sent when it fills more rows than the question is read with", async () => {
    const long = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
    const agent = new Agent(ASK(""), (key) => {
      if (key === "\r") return ["❯ "];
      const rows = PASTED.test(key) ? long.match(/.{1,30}(?: |$)/g)!.map((row) => `       ${row}`) : [];
      return [...ASK(rows[0]?.trim() ?? "").slice(0, -2), ...rows.slice(1), "", "  ↑/↓ to navigate · enter to select · esc to cancel"];
    });
    expect((await write(agent, long)).result).toBe("sent");
    expect(enters(agent)).toBe(1);
  });

  it("is sent when it pushes the question's first rows off the screen", async () => {
    const agent = new Agent(LONG_ASK(""), (key) => (key === "\r" ? NEXT : LONG_ASK(PASTED.exec(key)?.[1] ?? "")));
    expect((await write(agent)).result).toBe("sent");
    expect(enters(agent)).toBe(1);
  });

  it("goes with a yes only once Tab opened its box, where it would be keys of its own", async () => {
    const opens = new Agent(ALLOW(null), (key) => (key === "\r" ? ["❯ "] : ALLOW(PASTED.exec(key)?.[1] ?? "")), 300);
    const yes = amendBox(opens.read()!.options[0], "Claude");
    expect((await write(opens, "1 more", yes)).result).toBe("sent");
    expect(opens.typed).toEqual(["\t", "\x1b[200~1 more\x1b[201~", "\r"]);
    const shut = new Agent(ALLOW(null), () => null);
    expect((await write(shut, "1 more", yes)).result).toBe("changed");
    expect(shut.typed).toEqual(["\t"]);
  });

  it.each([
    ["the next command", COMMAND("git push origin main", null)],
    ["the chat above it", ["⏺ Bash(ls)", "  ⎿  Yes, push", ...COMMAND("git status", null)]],
  ])("never approves the next command when its words are in %s", async (_, next) => {
    const agent = new Agent(COMMAND("npm test", null), (key) =>
      key === "\r" ? next : COMMAND("npm test", PASTED.exec(key)?.[1] ?? ""),
    );
    const yes = amendBox(agent.read()!.options[0], "Claude");
    expect((await write(agent, "push", yes)).result).toBe("sent");
    expect(enters(agent)).toBe(1);
  });

  it("isn't sent to the next command that came up meanwhile", async () => {
    const agent = new Agent(COMMAND("npm test", null), (key) =>
      PASTED.test(key) ? COMMAND("git push origin main", null) : COMMAND("npm test", ""),
    );
    const yes = amendBox(agent.read()!.options[0], "Claude");
    expect((await write(agent, "push", yes)).result).toBe("changed");
    expect(enters(agent)).toBe(0);
  });

  it.each([
    ["more", ["Yes"], ["Yes", AGAIN]],
    ["fewer", ["Yes", AGAIN], ["Yes"]],
  ])("isn't sent with a no to the next command, which lists %s answers", async (_, yeses, others) => {
    const agent = new Agent(REFUSE("npm test", yeses, null), (key) =>
      PASTED.test(key) ? REFUSE("git push origin main", others, null) : REFUSE("npm test", yeses, ""),
    );
    const no = amendBox(agent.read()!.options[yeses.length], "Claude");
    expect((await write(agent, "push", no)).result).toBe("changed");
    expect(enters(agent)).toBe(0);
  });

  it("goes with a no whose words push the command's first rows off the screen", async () => {
    const run = "npm test --runInBand --coverage";
    const agent = new Agent(REFUSE(run, ["Yes"], null), (key) => {
      if (key === "\r") return ["❯ "];
      const words = PASTED.exec(key)?.[1];
      return words ? REFUSE(run, ["Yes"], words).slice(2) : REFUSE(run, ["Yes"], "");
    });
    const no = amendBox(agent.read()!.options[1], "Claude");
    expect((await write(agent, "use pnpm", no)).result).toBe("sent");
    expect(enters(agent)).toBe(1);
  });

  it("goes with a yes once more while the same command waits", async () => {
    const agent = new Agent(COMMAND("npm test", null), (key, at) => {
      if (key === "\r" && at.swallows-- <= 0) return ["❯ "];
      at.held = PASTED.exec(key)?.[1] ?? at.held;
      return COMMAND("npm test", at.held);
    });
    agent.swallows = 1;
    const yes = amendBox(agent.read()!.options[0], "Claude");
    expect((await write(agent, "push", yes)).result).toBe("sent");
    expect(enters(agent)).toBe(2);
  });
});

describe("a listed answer picked in place of one's own", () => {
  it("empties the box first, as Claude sends its words along", async () => {
    const agent = new Agent(ASK("Purple, like the logo"), question);
    const now = agent.read()!;
    let after: AgentDialog | null = null;
    void emptyOwnAnswer(agent, now, now.options[0]).then((dialog) => (after = dialog));
    await vi.advanceTimersByTimeAsync(1000);
    expect(agent.typed.join("")).toMatch(/^\x15+$/);
    expect(own(after!).text).toBe("");
    expect(answerKeys(after!, now.options[0])).toBe("\x1b[A\x1b[A\r");
  });

  it("is picked once the emptied box leaves room for the whole question", async () => {
    const agent = new Agent(LONG_ASK("Purple, like the logo"), (key) => LONG_ASK(key.startsWith("\x15") ? "" : "Purple"));
    const now = agent.read()!;
    let after: AgentDialog | null = null;
    void emptyOwnAnswer(agent, now, now.options[0]).then((dialog) => (after = dialog));
    await vi.advanceTimersByTimeAsync(1000);
    expect(after!.question).toMatch(/^The migration locks .* against production\?$/);
    expect(own(after!).text).toBe("");
  });

  it("leaves an empty box, a pick-many question and Chat about this as they are", async () => {
    const agent = new Agent(ASK(""), question);
    const now = agent.read()!;
    expect(await emptyOwnAnswer(agent, now, now.options[0])).toBe(now);
    const held = parseAgentDialog(ASK("Purple"), 80)!;
    const many = { ...held, submit: { ...held.options[0], key: "\t", label: "Submit" } };
    expect(await emptyOwnAnswer(agent, many, many.submit)).toBe(many);
    expect(await emptyOwnAnswer(agent, held, own(held))).toBe(held);
    expect(agent.typed).toEqual([]);
  });
});
