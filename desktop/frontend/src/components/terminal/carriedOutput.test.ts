// @vitest-environment happy-dom
import { SerializeAddon } from "@xterm/addon-serialize";
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import { carryOutput, discardCarriedOutput, restoreCarriedOutput } from "./carriedOutput";

function terminal(cols = 40, rows = 6) {
  const term = new Terminal({ cols, rows, scrollback: 1000, allowProposedApi: true });
  const serialize = new SerializeAddon();
  term.loadAddon(serialize);
  return { term, serialize };
}

const write = (term: Terminal, data: string) => new Promise<void>((done) => term.write(data, done));

function lines(term: Terminal): string[] {
  const buffer = term.buffer.normal;
  const all = Array.from({ length: buffer.length }, (_, i) => buffer.getLine(i)!.translateToString(true));
  return all.join("\n").trimEnd().split("\n");
}

describe("carriedOutput", () => {
  it("puts the old scrollback above what the new terminal prints", async () => {
    const old = terminal();
    for (let i = 1; i <= 20; i++) await write(old.term, `line ${i}\r\n`);
    await write(old.term, "[Connection lost — reconnecting…]\r\n");
    carryOutput("new", old);

    const next = terminal(80, 24);
    restoreCarriedOutput("new", next.term);
    await write(next.term, "box$ ");

    expect(lines(next.term)).toEqual([
      ...Array.from({ length: 20 }, (_, i) => `line ${i + 1}`),
      "[Connection lost — reconnecting…]",
      "box$",
    ]);
  });

  it("starts the new terminal on its own line", async () => {
    const old = terminal();
    await write(old.term, "half a line");
    carryOutput("new", old);
    const next = terminal();
    restoreCarriedOutput("new", next.term);
    await write(next.term, "box$ ");
    expect(lines(next.term)).toEqual(["half a line", "box$"]);
  });

  it("leaves a full-screen app's screen behind", async () => {
    const old = terminal();
    await write(old.term, "before vim\r\n\x1b[?1049h\x1b[Hthe file being edited");
    carryOutput("new", old);
    const next = terminal();
    restoreCarriedOutput("new", next.term);
    await write(next.term, "box$ ");
    expect(lines(next.term)).toEqual(["before vim", "box$"]);
  });

  it("gives it to one terminal, once", async () => {
    const old = terminal();
    await write(old.term, "kept\r\n");
    carryOutput("new", old);
    carryOutput("closed", old);
    discardCarriedOutput("closed");

    for (const [id, expected] of [["other", ""], ["closed", ""], ["new", "kept"], ["new", ""]]) {
      const next = terminal();
      restoreCarriedOutput(id, next.term);
      await write(next.term, "");
      expect(lines(next.term)).toEqual([expected]);
    }
  });
});
