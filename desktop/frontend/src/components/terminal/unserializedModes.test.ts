// @vitest-environment happy-dom
import { SerializeAddon } from "@xterm/addon-serialize";
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import { outputOf } from "./carriedOutput";
import { unserializedModes } from "./unserializedModes";

const terminal = () => new Terminal({ allowProposedApi: true, vtExtensions: { kittyKeyboard: true } });
const write = (term: Terminal, data: string) => new Promise<void>((r) => term.write(data, r));

describe("unserializedModes", () => {
  it("gives a snapshot of Claude's screen its clicks and keys", async () => {
    const owner = terminal();
    const serialize = new SerializeAddon();
    owner.loadAddon(serialize);
    await write(owner, "\x1b[?1049h\x1b[>5u\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006hready");
    expect(unserializedModes(owner)).toBe("\x1b[?1006h\x1b[=5u");

    const mirror = terminal();
    await write(mirror, outputOf({ term: owner, serialize })!.data);
    expect(unserializedModes(mirror)).toBe(unserializedModes(owner));

    await write(mirror, "\x1b[<u\x1b[?1006l\x1b[?1049l");
    expect(unserializedModes(mirror)).toBe("");
  });

  it("adds nothing for a shell", async () => {
    const term = terminal();
    await write(term, "$ ");
    expect(unserializedModes(term)).toBe("");
  });
});
