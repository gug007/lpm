import { Terminal } from "@xterm/xterm";
import { afterEach, describe, expect, it, vi } from "vitest";
import source from "../../../../../mobile/shared/web/submit.js?raw";

type Submit = ((
  term: Terminal,
  text: string,
  agent: string,
  input: (data: string) => void,
  lastOutputAt: () => number,
  covered: boolean,
  ended: boolean,
) => Promise<string | undefined>) & { watchModes: (term: Terminal) => void };

const submit = new Function(`${source}; return LpmSubmit;`)() as Submit;

async function phone(drawn: string): Promise<Terminal> {
  const term = new Terminal({ allowProposedApi: true, cols: 80, rows: 10 });
  submit.watchModes(term);
  await new Promise<void>((done) => term.write(drawn, done));
  return term;
}

async function send(term: Terminal, agent: string, text: string, ended = false, covered = true) {
  const sent: string[] = [];
  let at = performance.now();
  const held = await submit(term, text, agent, (data) => { sent.push(data); at = performance.now(); }, () => at, covered, ended);
  return { sent, held };
}

const CODEX = "› \x1b[2mAsk Codex to do anything\x1b[0m\r\n\r\n  ← for agents · ? for shortcuts";

describe("a message sent from the phone", () => {
  it("goes out as a paste with its own Enter to an agent whose modes the replay left out", async () => {
    const { sent } = await send(await phone(CODEX), "codex", "Fix it\nand test it");
    expect(sent).toEqual(["\x1b[200~Fix it\rand test it\x1b[201~", "\r"]);
  });

  it("waits for an agent that is still starting", async () => {
    const term = await phone("$ codex\x1b[?2004l\r\n");
    setTimeout(() => term.write(`\x1b[?2004h\x1b[?1004h${CODEX}`), 300);
    const { sent } = await send(term, "codex", "Fix it");
    expect(sent).toEqual(["\x1b[200~Fix it\x1b[201~", "\r"]);
  });

  it("doesn't end on a backslash, which Claude and Enter make a line break of", async () => {
    const RULE = "─".repeat(40);
    const { sent } = await send(await phone(`\x1b[?2004h\x1b[?1004h${RULE}\r\n❯ \r\n${RULE}\r\n`), "claude", "C:\\work\\");
    expect(sent[0]).toBe("\x1b[200~C:\\work\\ \x1b[201~");
  });

  describe("for an agent that didn't start", () => {
    const TEXT = "Fix it\nrm -r old\nand test it";
    afterEach(() => void vi.useRealTimers());

    async function sendToShell(covered: boolean) {
      const term = await phone("$ claude\x1b[?2004l\r\nclaude: command not found\r\n$ ");
      vi.useFakeTimers();
      const sending = send(term, "claude", TEXT, false, covered);
      await vi.advanceTimersByTimeAsync(35_000);
      return sending;
    }

    it("is handed back from the chat, not run by the shell", async () => {
      const { sent, held } = await sendToShell(true);
      expect(sent).toEqual([]);
      expect(held).toBe("quit");
    });

    it("waits at the shell's prompt on one line where the terminal shows it", async () => {
      const { sent, held } = await sendToShell(false);
      expect(sent).toEqual(["Fix it rm -r old and test it"]);
      expect(held).toBeUndefined();
    });
  });

  it("stays out of the shell an agent left behind", async () => {
    const { sent, held } = await send(await phone(`${CODEX}\x1b[?1004l\r\n$ `), "codex", "Fix it", true);
    expect(sent).toEqual([]);
    expect(held).toBe("quit");
  });
});
