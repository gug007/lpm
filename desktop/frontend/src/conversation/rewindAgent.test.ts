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
  view: "input" as "input" | "list" | "menu",
  at: 0,
  input: "",
  deaf: 0,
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
  if (view === "input") return ["⏺ ok", RULE, `❯ ${input}`, RULE];
  if (view === "menu") return ["  Rewind", "", ...quote(prompts[at]), "", "  ❯ 1. Restore conversation", "    2. Never mind"];
  const names = [...prompts.map(cut), "(current)"];
  const top = Math.max(0, Math.min(at, names.length - fits));
  const shown = names.slice(top, top + fits).map((name, i) => `  ${top + i === at ? "❯" : " "} ${name}`);
  const below = names.length - top - fits;
  return ["  Rewind", "", "  Restore the conversation to the point before…", "", ...shown, ...(below > 0 ? [`    ↓ ${below} more`] : [])];
}

function press(data: string) {
  const { prompts, view } = claude;
  if (view === "list" && data === UP) {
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
  else if (data === "\r" && claude.input === "/rewind") {
    Object.assign(claude, { input: "", view: "list", at: prompts.length });
  } else claude.input += data;
}

vi.mock("../terminal-io", () => ({ sendTerminalInput: vi.fn(async (_id: string, data: string) => press(data)) }));
vi.mock("./agentScreen", async () => {
  const { agentInput } = await import("./rewindScreen");
  return {
    screenRows: () => screen(),
    heldInput: () => agentInput(screen()),
    sleep: async () => {},
    until: async <T,>(read: () => T) => read() || null,
  };
});

const { rewindAgent } = await import("./rewind");

const rewind = (prompt: string, later: string[]) =>
  rewindAgent("term", { prompt, later, changed: 0, ran: false, paths: [] }, false);

const say = (word: string) => `Reply with one word and nothing else, please: ${word}`;

beforeEach(() => {
  Object.assign(claude, { prompts: [], width: 30, fits: 5, view: "input", at: 0, input: "", deaf: 0 });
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

  it("goes on when the list misses the first key", async () => {
    claude.prompts = ["Fix it", "Ship it"];
    claude.deaf = 1;
    await rewind("Fix it", ["Ship it"]);
    expect(claude.prompts).toEqual([]);
  });

  it("leaves Claude as it was when the prompt isn't in its list", async () => {
    claude.prompts = ["Fix it", "Ship it"];
    claude.deaf = 5;
    await expect(rewind("Fix it", ["Ship it"])).rejects.toThrow("isn't in Claude's rewind list");
    expect(claude).toMatchObject({ view: "input", input: "", prompts: ["Fix it", "Ship it"] });
  });
});
