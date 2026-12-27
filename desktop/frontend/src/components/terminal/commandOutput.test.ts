// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { followCommands, lastCommandOutput } from "./commandOutput";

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
