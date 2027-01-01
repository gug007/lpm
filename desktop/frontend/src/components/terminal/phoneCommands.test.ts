import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import source from "../../../../../mobile/shared/web/commands.js?raw";
import { AI_CLI_OPTIONS } from "../../types";
import { commandAbove, followCommands, lastCommandOutput, type CommandOutput } from "./commandOutput";

interface Above {
  command: string;
  code?: number;
  ms?: number;
  line: number;
}
const phone = new Function("window", `${source}; return window.LpmCommands;`)({}) as {
  follow: (term: Terminal, live: () => boolean, now: () => number) => { above: () => Above | null; last: () => CommandOutput | null };
  AGENTS: string[];
};

const lines = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name} ${i}\r\n`).join("");
const ran = (command: string, output: string, code = 0) =>
  `$ ${command}\r\n\x1b]7703;${command}\x07${output}\x1b]7704;${code}\x07`;

const OUTPUTS: Record<string, string> = {
  "two commands": `${ran("make", lines("make", 20))}${ran("go test -v ./...", lines("test", 20), 1)}$ `,
  "one still running": `${ran("ls", "a\r\n")}$ npm run dev\r\n\x1b]7703;npm run dev\x07${lines("dev", 30)}`,
  "a command over several rows": `${ran(`echo ${"a".repeat(90)}`, lines("x", 30))}$ `,
  "an agent": `${ran("FOO=1 /usr/bin/claude --resume", lines("c", 30))}$ `,
  "a full-screen program": `$ vim\r\n\x1b]7703;vim\x07${lines("v", 30)}\x1b[?1049h`,
  "a shell without marks": lines("plain", 40),
  "a long line of wide characters": `${ran("cat notes", `${"日本語 ok ".repeat(40)}\r\nend  \r\n`)}$ `,
  "an open last line": `${ran("printf hi", "hi")}\r\n$ `,
  "a screen it cleared": `${ran("make", lines("make", 20))}${ran("clear", "\x1b[H\x1b[2J\x1b[3J")}$ `,
};

describe("lpm Link's terminal page", () => {
  it.each(Object.entries(OUTPUTS))("finds the same commands as the desktop for %s", async (_, output) => {
    const term = new Terminal({ cols: 60, rows: 10, allowProposedApi: true });
    followCommands(term);
    const { above, last } = phone.follow(term, () => false, () => 0);
    await new Promise<void>((done) => term.write(output, done));
    expect(last()).toEqual(lastCommandOutput(term));
    for (let line = 0; line <= term.buffer.active.baseY; line++) {
      term.scrollToLine(line);
      expect(above()).toEqual(commandAbove(term));
    }
  });

  it("times only what ran while it was watching", async () => {
    const term = new Terminal({ cols: 60, rows: 10, allowProposedApi: true });
    let live = false;
    let now = 0;
    const { above } = phone.follow(term, () => live, () => now);
    const write = (text: string) => new Promise<void>((done) => term.write(text, done));
    await write(ran("make", lines("make", 20)));
    live = true;
    await write(`$ go test\r\n\x1b]7703;go test\x07${lines("test", 20)}`);
    now = 72_000;
    await write("\x1b]7704;1\x07$ ");
    term.scrollToLine(25);
    expect(above()).toMatchObject({ command: "go test", code: 1, ms: 72_000 });
    term.scrollToLine(5);
    expect(above()).toMatchObject({ command: "make", ms: undefined });
  });

  it("knows the agents the desktop does", () => {
    expect([...phone.AGENTS].sort()).toEqual(AI_CLI_OPTIONS.map((o) => o.value as string).sort());
  });
});
