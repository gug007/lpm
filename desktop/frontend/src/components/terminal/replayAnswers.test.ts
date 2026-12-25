// @vitest-environment happy-dom
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import peerClientSource from "../../../src-tauri/src/peerclient.rs?raw";
import { isFullReplay, replayAnswers } from "./replayAnswers";

const ASKS = "\x1b[>0q\x1b[c\x1b[>c\x1b[6n\x1b[?2026$p\x1b]11;?\x07";

function screen() {
  const sent: string[] = [];
  const term = new Terminal({ allowProposedApi: true, cols: 80, rows: 24 });
  const replay = replayAnswers(term, (data) => sent.push(data));
  term.onData((data) => {
    if (!replay.drops(data)) sent.push(data);
  });
  const parsed = (write: (data: string, done: () => void) => void, data: string) =>
    new Promise<void>((done) => write(data, done));
  return { sent, term, replay, parsed };
}

describe("replayAnswers", () => {
  it("leaves what a replay asks unanswered", async () => {
    const { sent, term, replay, parsed } = screen();
    await parsed((d, done) => replay.write(d, done), `${ASKS}storefront %`);
    expect(sent).toEqual([]);
    expect(term.buffer.active.getLine(0)?.translateToString(true)).toBe("storefront %");
  });

  it("answers a program that asks after it", async () => {
    const { sent, term, replay, parsed } = screen();
    await parsed((d, done) => replay.write(d, done), ASKS);
    await parsed((d, done) => term.write(d, done), "\x1b[c");
    expect(sent).toHaveLength(1);
  });

  it("answers what is asked before and after it", async () => {
    const { sent, term, replay, parsed } = screen();
    term.write("a\x1b[6n");
    replay.write("bc\x1b[6n");
    await parsed((d, done) => term.write(d, done), "d\x1b[6n");
    expect(sent).toEqual(["\x1b[1;2R", "\x1b[1;5R"]);
  });

  it("lets typing through meanwhile", () => {
    const { sent, term, replay } = screen();
    replay.write(ASKS);
    for (const typed of ["a", "\r", "\x1b[A", "\x1b", "\x1b[13;2u", "\x1b[200~ls\x1b[201~"]) term.input(typed);
    expect(sent).toEqual(["a", "\r", "\x1b[A", "\x1b", "\x1b[13;2u", "\x1b[200~ls\x1b[201~"]);
  });

  it("tells focus only to a program that still listens for it", async () => {
    for (const [ending, heard] of [["", ["\x1b[O"]], ["\x1b[?1004l", []]] as const) {
      const { sent, replay, parsed } = screen();
      await parsed((d, done) => replay.write(d, done), `\x1b[?1004h${ending}`);
      expect(sent).toEqual(heard);
    }
  });

  it("knows a connected computer's full replay from its live output", () => {
    const written = peerClientSource.match(/SCREEN_RESET: &str = "([^"]*)"/)?.[1];
    if (!written) throw new Error("SCREEN_RESET not found");
    const reset = written.replace(/\\x([0-9a-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    expect([isFullReplay(`${reset}hi`), isFullReplay("hi"), isFullReplay("\x1b[?1049l")]).toEqual([true, false, false]);
  });
});
