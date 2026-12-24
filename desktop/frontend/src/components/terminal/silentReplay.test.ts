import { afterEach, describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { silentReplay } from "./silentReplay";

const CURSOR = "\x1b[6n";
const DEVICE = "\x1b[c";

let term: Terminal;

function pane() {
  term = new Terminal({ allowProposedApi: true });
  const past = silentReplay(term);
  const sent: string[] = [];
  term.onData((data) => {
    if (!past.replaying()) sent.push(data);
  });
  return { past, sent, parsed: () => new Promise<void>((done) => term.write("", done)) };
}

afterEach(() => term.dispose());

describe("silentReplay", () => {
  it("draws the old output and leaves its questions unanswered", async () => {
    const { past, sent, parsed } = pane();
    past.write(() => term.write(`PS> ${CURSOR}${DEVICE}`));
    await parsed();
    expect(term.buffer.active.getLine(0)?.translateToString(true)).toBe("PS> ");
    expect(sent).toEqual([]);
  });

  it("answers what is asked before and after it", async () => {
    const { past, sent, parsed } = pane();
    term.write(`a${CURSOR}`);
    past.write(() => term.write(`bc${CURSOR}`));
    term.write(`d${CURSOR}`);
    await parsed();
    expect(sent).toEqual(["\x1b[1;2R", "\x1b[1;5R"]);
  });
});
