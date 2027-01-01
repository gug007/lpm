// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { commandAbove, followCommands, lastCommandOutput, quotedOutput } from "./commandOutput";

const PROMPT = "$ ";
const start = (command: string) => `\x1b]7703;${command}\x07`;
const end = (code: number) => `\x1b]7704;${code}\x07`;
const ran = (command: string, output: string, code = 0) =>
  `${PROMPT}${command}\r\n${start(command)}${output}${end(code)}`;

async function terminal(text: string, options: { rows?: number; scrollback?: number } = {}) {
  const term = new Terminal({ cols: 60, rows: 10, allowProposedApi: true, ...options });
  followCommands(term);
  await new Promise<void>((done) => term.write(text, done));
  return term;
}
const read = async (text: string, max = 200) => lastCommandOutput(await terminal(text), max);

describe("lastCommandOutput", () => {
  it("holds the last command, all it printed and how it ended", async () => {
    const text = ran("ls", "a  b\r\n") + ran("npm run build", "building\r\n\r\n[ERROR] no\r\n", 1) + PROMPT;
    expect(await read(text)).toEqual({ command: "npm run build", code: 1, output: "building\n\n[ERROR] no" });
  });

  it("reaches back past the screen, up to the limit, keeping the end", async () => {
    const lines = Array.from({ length: 40 }, (_, i) => `line ${i}\r\n`).join("");
    expect((await read(ran("seq", lines) + PROMPT))?.output.split("\n")).toHaveLength(40);
    expect((await read(ran("seq", lines) + PROMPT, 3))?.output).toBe("line 37\nline 38\nline 39");
  });

  it("keeps a last line without a line break", async () => {
    expect((await read(ran("printf hi", "hi") + `\r\n${PROMPT}`))?.output).toBe("hi");
  });

  it("starts after a clear the command did itself", async () => {
    const text = ran("ls", "old\r\n") + ran("vite build", "\x1b[2J\x1b[3J\x1b[Hbuilt\r\n") + PROMPT;
    expect((await read(text))?.output).toBe("built");
  });

  it("is not there while a command runs, for an agent, or once cleared", async () => {
    expect(await read(`${PROMPT}npm run dev\r\n${start("npm run dev")}ready\r\n`)).toBeNull();
    expect(await read(ran("claude", "bye\r\n") + PROMPT)).toBeNull();
    expect(await read(ran("clear", "\x1b[H\x1b[2J") + PROMPT)).toBeNull();
    expect(await read(`${PROMPT}ls\r\na b\r\n${PROMPT}`)).toBeNull();
  });
});

describe("commandAbove", () => {
  const lines = (name: string, count = 20) => Array.from({ length: count }, (_, i) => `${name} ${i}\r\n`).join("");
  // `make` is typed on row 0, `go test` on row 21, and the last prompt is on 42.
  const both = ran("make", lines("make")) + ran("go test -v ./...", lines("test"), 1) + PROMPT;
  const at = (term: Terminal, line: number) => {
    term.scrollToLine(line);
    return commandAbove(term);
  };

  it("names the command whose output tops the screen, and where it was typed", async () => {
    const term = await terminal(both);
    expect(commandAbove(term)).toBeNull();
    expect(at(term, 30)).toEqual({ command: "go test -v ./...", code: 1, ms: undefined, line: 21 });
    expect(at(term, 22)?.command).toBe("go test -v ./...");
    expect(at(term, 21)).toBeNull();
    expect(at(term, 12)).toMatchObject({ command: "make", code: 0, line: 0 });
    expect(at(term, 0)).toBeNull();
  });

  it("goes back to the first row of a command typed over several", async () => {
    const long = `echo ${"a".repeat(90)}`;
    const term = await terminal(ran("ls", "a\r\n") + ran(long, lines("x", 30)) + PROMPT);
    expect(at(term, 10)?.line).toBe(2);
  });

  it("says a running command has not ended, and keeps one whose own line is gone", async () => {
    const running = await terminal(`${PROMPT}npm run dev\r\n${start("npm run dev")}${lines("dev", 30)}`);
    expect(at(running, 5)).toEqual({ command: "npm run dev", code: undefined, ms: undefined, line: 0 });
    const trimmed = await terminal(ran("seq", lines("n", 60)) + PROMPT, { scrollback: 20 });
    expect(at(trimmed, 3)).toMatchObject({ command: "seq", line: 0 });
  });

  it("is silent for agents, unnamed commands and full-screen programs", async () => {
    expect(at(await terminal(ran("claude", lines("c")) + PROMPT), 5)).toBeNull();
    expect(at(await terminal(ran("", lines("s")) + PROMPT), 5)).toBeNull();
    expect(at(await terminal(lines("plain", 30)), 5)).toBeNull();
    const vim = await terminal(`${PROMPT}vim\r\n${start("vim")}${lines("v", 20)}\x1b[?1049h`);
    expect(commandAbove(vim)).toBeNull();
  });

  it("times a command as its computer did, once each", async () => {
    let last: { command: string; code: number; ms: number; at: number } | undefined;
    const term = new Terminal({ cols: 60, rows: 10, allowProposedApi: true });
    followCommands(term, () => last);
    const write = (text: string) => new Promise<void>((done) => term.write(text, done));
    await write(ran("make", lines("make")));
    last = { command: "make", code: 0, ms: 72_000, at: 1 };
    expect(at(term, 5)?.ms).toBe(72_000);
    await write(ran("make", lines("make")) + PROMPT);
    expect(at(term, 30)).toMatchObject({ command: "make", ms: undefined });
    expect(at(term, 5)?.ms).toBe(72_000);
  });
});

it("quotes the command over all it printed that is still kept", async () => {
  const long = Array.from({ length: 300 }, (_, i) => `line ${i}`);
  const term = await terminal(ran("ls", "a.txt\r\n") + ran("seq 300", `${long.join("\r\n")}\r\n`) + PROMPT);
  expect(quotedOutput(lastCommandOutput(term)!)).toBe(["$ seq 300", ...long].join("\n"));
  expect(quotedOutput({ command: "true", code: 0, output: "" })).toBe("$ true");
});
