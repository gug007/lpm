import { beforeEach, describe, expect, it, vi } from "vitest";

const RULE = "─".repeat(40);
const ESC = "\x1b";
const UP = "\x1b[A";

// Claude Code's /rewind as it draws it: `at` is the prompt picked, one past the
// last for "(current)".
const claude = vi.hoisted(() => ({
  prompts: [] as string[],
  width: 30,
  fits: 5,
  view: "input" as "input" | "list" | "menu" | "question" | "over",
  // A helper asks once a command is typed: in place of the box, or over it.
  asks: null as null | "question" | "over",
  declined: false,
  at: 0,
  input: "",
  shell: false,
  ran: [] as string[],
  deaf: 0,
  // How long after a key the list draws it.
  late: 0,
  now: 0,
  drawn: [] as { at: number; key: string }[],
}));

function cut(prompt: string) {
  const [line, ...rest] = prompt.split("\n");
  return line.length > claude.width ? `${line.slice(0, claude.width - 1)}…` : rest.length ? `${line}…` : line;
}

function quote(prompt: string) {
  const lines = prompt.split("\n").flatMap((line) => line.match(new RegExp(`.{1,${claude.width}}`, "g")) ?? []);
  return [...lines.slice(0, 3), "(2m ago)"].map((line) => `  │ ${line}`);
}

function screen(): string[] {
  const { prompts, view, at, fits, input } = claude;
  if (view === "input") return ["⏺ ok", RULE, `${claude.shell ? "!" : "❯"} ${input}`, RULE];
  if (view === "question") return ["⏺ ok", RULE, " Do you want to proceed?", " ❯ 1. Yes", "   2. No", " esc to cancel"];
  if (view === "over") {
    return [RULE, " Do you want to proceed?", "   1. Yes", "   2. No", "  Send or clear your message to answer · esc to decline", RULE, `❯ ${input}`, RULE];
  }
  if (view === "menu") return ["  Rewind", "", ...quote(prompts[at]), "", "  ❯ 1. Restore conversation", "    2. Never mind"];
  const names = [...prompts.map(cut), "(current)"];
  const top = Math.max(0, Math.min(at, names.length - fits));
  const shown = names.slice(top, top + fits).map((name, i) => `  ${top + i === at ? "❯" : " "} ${name}`);
  const below = names.length - top - fits;
  return ["  Rewind", "", "  Restore the conversation to the point before…", "", ...shown, ...(below > 0 ? [`    ↓ ${below} more`] : [])];
}

function press(data: string) {
  const { prompts, view } = claude;
  if (view === "question" || view === "over") {
    if (data === ESC || data === "\r") claude.declined = true;
    if (/^\x7f+$/.test(data)) claude.input = claude.input.slice(0, -data.length);
    return;
  }
  if (claude.asks && data === "/rewind") Object.assign(claude, { input: data, view: claude.asks });
  else if (view === "list" && data === UP) {
    if (claude.deaf > 0) {
      claude.deaf--;
      claude.input = prompts[prompts.length - 1];
    } else claude.at = Math.max(0, claude.at - 1);
  } else if (view === "list" && data === "\r") claude.view = "menu";
  else if (view === "menu" && data === "1") {
    claude.input = prompts[claude.at];
    claude.prompts = prompts.slice(0, claude.at);
    claude.view = "input";
  } else if (data === ESC && view === "menu") claude.view = "list";
  else if (data === ESC && view === "list") claude.view = "input";
  else if (data === ESC || data === "\x03") claude.input = "";
  else if (data === "\r" && claude.shell) claude.ran.push(claude.input);
  else if (data === "\x7f" && claude.input === "") claude.shell = false;
  else if (data === "\r" && claude.input === "/rewind") {
    Object.assign(claude, { input: "", view: "list", at: prompts.length });
  } else claude.input += data;
}

function pass(ms: number) {
  claude.now += ms;
  while (claude.drawn.length > 0 && claude.drawn[0].at <= claude.now) press(claude.drawn.shift()!.key);
}

vi.mock("../terminal-io", () => ({
  sendTerminalInput: vi.fn(async (_id: string, data: string) => {
    if (data === UP) claude.drawn.push({ at: claude.now + claude.late, key: data });
    else press(data);
    pass(0);
  }),
  // The computer it runs on keeps it from a question.
  sendMessageEnter: vi.fn(async () => void (claude.view === "input" && press("\r"))),
}));
vi.mock("./agentScreen", async () => {
  const { agentInput, inShellMode } = await import("./rewindScreen");
  return {
    screenRows: () => screen(),
    heldInput: () => agentInput(screen()),
    heldInShellMode: () => inShellMode(screen()),
    sleep: async (ms: number) => pass(ms),
    until: async <T,>(read: () => T, within: number) => {
      const end = claude.now + within;
      for (;;) {
        const value = read();
        if (value) return value;
        if (claude.now > end) return null;
        pass(60);
      }
    },
  };
});

const { rewindAgent } = await import("./rewind");

const rewind = (prompt: string, later: string[]) =>
  rewindAgent("term", { prompt, later, changed: 0, ran: false, paths: [] }, false);

const say = (word: string) => `Reply with one word and nothing else, please: ${word}`;

beforeEach(() => {
  Object.assign(claude, { prompts: [], width: 30, fits: 5, view: "input", at: 0, asks: null, declined: false, input: "", shell: false, ran: [], deaf: 0, late: 0, now: 0, drawn: [] });
});

describe("rewindAgent", () => {
  it("goes back to the prompt asked for among ones cut to the same words", async () => {
    claude.prompts = [say("apricot"), say("banana"), say("cherry")];
    await rewind(say("apricot"), [say("banana"), say("cherry")]);
    expect(claude.prompts).toEqual([]);
    expect(claude.input).toBe("");
  });

  it("passes the later prompts that read the same", async () => {
    claude.prompts = ["Go on", "Fix it\nplease", "Go on", "Fix it"];
    await rewind("Fix it\nplease", ["Go on", "Fix it"]);
    expect(claude.prompts).toEqual(["Go on"]);
  });

  it("finds a prompt further up than the list shows at once", async () => {
    claude.prompts = Array.from({ length: 12 }, (_, i) => `Prompt ${i + 1}`);
    await rewind("Prompt 2", claude.prompts.slice(2));
    expect(claude.prompts).toEqual(["Prompt 1"]);
  });

  it("clears what was left unsent in Claude's input first", async () => {
    claude.prompts = ["Fix it"];
    claude.input = "half a prompt";
    await rewind("Fix it", []);
    expect(claude.prompts).toEqual([]);
    expect(claude.input).toBe("");
  });

  it("doesn't run a shell command left unsent there", async () => {
    claude.prompts = ["Fix it"];
    Object.assign(claude, { shell: true, input: " echo cart ready" });
    await rewind("Fix it", []);
    expect(claude.ran).toEqual([]);
    expect(claude.prompts).toEqual([]);
  });

  it("leaves shell mode first, where /rewind would run as a command", async () => {
    claude.prompts = ["Fix it"];
    claude.shell = true;
    await rewind("Fix it", []);
    expect(claude.ran).toEqual([]);
    expect(claude.prompts).toEqual([]);
  });

  it("goes on when the list misses the first key", async () => {
    claude.prompts = ["Fix it", "Ship it"];
    claude.deaf = 1;
    await rewind("Fix it", ["Ship it"]);
    expect(claude.prompts).toEqual([]);
  });

  it("waits for a list a busy computer draws late", async () => {
    claude.prompts = ["Fix it", "Ship it", "Test it"];
    claude.late = 3000;
    await rewind("Fix it", ["Ship it", "Test it"]);
    expect(claude.prompts).toEqual([]);
  });

  it("says the prompt isn't there within seconds of the top of the list", async () => {
    claude.prompts = ["Fix it", "Ship it"];
    await expect(rewind("Test it", [])).rejects.toThrow("isn't in Claude's rewind list");
    expect(claude.now).toBeLessThan(6000);
  });

  it("leaves Claude as it was when the prompt isn't in its list", async () => {
    claude.prompts = ["Fix it", "Ship it"];
    claude.deaf = 5;
    await expect(rewind("Fix it", ["Ship it"])).rejects.toThrow("isn't in Claude's rewind list");
    expect(claude).toMatchObject({ view: "input", input: "", prompts: ["Fix it", "Ship it"] });
  });

  it.each([
    ["in the box's place", "question"],
    ["over the box", "over"],
  ] as const)("leaves a question that comes up %s to the user", async (_, asks) => {
    Object.assign(claude, { prompts: ["Fix it"], asks });
    await expect(rewind("Fix it", [])).rejects.toThrow("didn't open its rewind list");
    expect(claude).toMatchObject({ view: asks, declined: false, prompts: ["Fix it"] });
    if (asks === "over") expect(claude.input).toBe("");
  });
});
