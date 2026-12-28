import { Terminal } from "@xterm/xterm";
import { afterEach, describe, expect, it, vi } from "vitest";
import source from "../../../../../mobile/shared/web/submit.js?raw";
import { CODEX_NOTES } from "../../agentDialog.fixtures";
import { CODEX_PUBLISH } from "../../agentDialogCodex.fixtures";
import { CLAUDE_AUTO_MODE_NOTICE, CLAUDE_NEW_MCP_SERVERS } from "../../agentDialogUnnumbered.fixtures";
import {
  EFFORT_PANEL,
  FORM,
  ONE_QUESTION,
  OVER_A_DRAFT,
  PERMISSION,
  PICK_MANY,
  PLAN,
  PLAN_OF_A_SUBAGENT,
  REWIND_LIST,
  SANDBOX_PANEL,
} from "./phoneSubmit.fixtures";

type Submit = ((
  term: Terminal,
  text: string,
  agent: string,
  input: (data: string, again?: boolean) => void,
  lastOutputAt: () => number,
  covered: boolean,
  ended: boolean,
) => Promise<string | undefined>) & { watchModes: (term: Terminal) => void };

const submit = new Function(`${source}; return LpmSubmit;`)() as Submit;

async function phone(drawn: string, rows = 10): Promise<Terminal> {
  const term = new Terminal({ allowProposedApi: true, cols: 80, rows });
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

  it("says which Enter sends it, and which is pressed again while it stays in Claude's box", async () => {
    const rule = "─".repeat(40);
    const box = (text: string) => `\x1b[2J\x1b[H\x1b[?2004h\x1b[?1004h${rule}\r\n❯ ${text}\r\n${rule}\r\n  ? for shortcuts`;
    const term = await phone(box(""));
    const sent: [string, boolean | undefined][] = [];
    let at = performance.now();
    await submit(term, "Fix it", "claude", (data, again) => {
      sent.push([data, again]);
      const enters = sent.filter(([key]) => key === "\r").length;
      if (data !== "\r" || enters === 2) term.write(box(enters ? "" : "Fix it"), () => { at = performance.now(); });
    }, () => at, true, false);
    expect(sent).toEqual([["\x1b[200~Fix it\x1b[201~", undefined], ["\r", false], ["\r", true]]);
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

  describe("over a draft in the box of a Claude that draws late", () => {
    const RULE = "─".repeat(40);
    const box = (text: string) => `\x1b[H\x1b[2J\x1b[?2004h\x1b[?1004h${RULE}\r\n❯ ${text}\r\n${RULE}\r\n`;
    afterEach(() => void vi.useRealTimers());

    async function sendOver(draft: string, takes: Record<string, [ms: number, shows: string]>) {
      const term = await phone(box(draft));
      vi.useFakeTimers();
      const sent: string[] = [];
      let at = 0;
      const input = (data: string) => {
        sent.push(data);
        const [ms, shows] = takes[data] ?? [0, ""];
        setTimeout(() => term.write(box(shows), () => { at = performance.now(); }), ms);
      };
      const sending = submit(term, "Fix it", "claude", input, () => at, true, false);
      await vi.advanceTimersByTimeAsync(20_000);
      await sending;
      return sent;
    }

    const PASTE = "\x1b[200~Fix it\x1b[201~";

    it("waits for the draft to be set aside before the message goes in", async () => {
      let cleared = false;
      const takes = {
        "\x13": [2500, ""] as [number, string],
        get [PASTE](): [number, string] { cleared = performance.now() >= 2500; return [2500, "Fix it"]; },
        "\r": [100, ""] as [number, string],
      };
      expect(await sendOver("a draft", takes)).toEqual(["\x13", PASTE, "\r"]);
      expect(cleared).toBe(true);
    });

    it("presses Enter again when the draft stays and the first one is lost", async () => {
      let enters = 0;
      const takes = {
        "\x13": [0, "a draft"] as [number, string],
        [PASTE]: [2500, "a draftFix it"] as [number, string],
        get "\r"(): [number, string] { return ++enters === 1 ? [100, "a draftFix it"] : [100, ""]; },
      };
      expect(await sendOver("a draft", takes)).toEqual(["\x13", PASTE, "\r", "\r"]);
    });

    it("presses Enter again when a draft of a few lines hides the message below its first", async () => {
      let enters = 0;
      const takes = {
        "\x13": [0, "a draft\r\n  of two"] as [number, string],
        [PASTE]: [500, "a draft\r\n  of twoFix it"] as [number, string],
        get "\r"(): [number, string] { return ++enters === 1 ? [100, "a draft\r\n  of twoFix it"] : [100, ""]; },
      };
      expect(await sendOver("a draft\r\n  of two", takes)).toEqual(["\x13", PASTE, "\r", "\r"]);
    });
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

  describe("while the agent asks something", () => {
    const TEXT = "Also update the README";
    const TYPED = [`\x1b[200~${TEXT}\x1b[201~`, "\r"];
    const BOX = `${"─".repeat(80)}\r\n❯ \r\n${"─".repeat(80)}\r\n  ⏸ manual mode on`;
    const running = (rows: string[]) => `\x1b[?2004h\x1b[?1004h${rows.join("\r\n")}`;
    const OPENCODE = ["  ┃  △ Permission required", "  ┃  $ npm run build", "  ┃   Allow once   Always allow   Reject      ctrl+f fullscreen  ⇆ select  enter confirm"];

    afterEach(() => void vi.useRealTimers());

    async function sendTo(term: Terminal, agent: string, covered: boolean) {
      vi.useFakeTimers();
      const sending = send(term, agent, TEXT, false, covered);
      await vi.advanceTimersByTimeAsync(35_000);
      return sending;
    }

    const asked: [string, string, string[]][] = [
      ["a permission", "claude", PERMISSION],
      ["a plan", "claude", PLAN],
      ["one question", "claude", ONE_QUESTION],
      ["a pick-many question", "claude", PICK_MANY],
      ["a form", "claude", FORM],
      ["a subagent's plan", "claude", PLAN_OF_A_SUBAGENT],
      ["a permission over a draft", "claude", OVER_A_DRAFT],
      ["new MCP servers", "claude", CLAUDE_NEW_MCP_SERVERS],
      ["a notice", "claude", CLAUDE_AUTO_MODE_NOTICE],
      ["a Codex approval", "codex", CODEX_PUBLISH],
      ["a Codex question", "codex", CODEX_NOTES],
      ["an OpenCode permission", "opencode", OPENCODE],
    ];
    for (const covered of [false, true])
      it.each(asked)(`comes back from %s, ${covered ? "in the chat" : "in the terminal"}`, async (_, agent, rows) => {
        const { sent, held } = await sendTo(await phone(running(rows), 40), agent, covered);
        expect(sent).toEqual([]);
        expect(held).toBe("ask");
      });

    it("goes out once the question is answered", async () => {
      const term = await phone(running(PERMISSION), 40);
      vi.useFakeTimers();
      const sending = send(term, "claude", TEXT, false, false);
      setTimeout(() => term.write(`\x1b[2J\x1b[H${BOX}`), 300);
      await vi.advanceTimersByTimeAsync(35_000);
      const { sent, held } = await sending;
      expect(sent).toEqual(TYPED);
      expect(held).toBeUndefined();
    });

    it("stays out of Claude's list of messages to go back to, which asks nothing", async () => {
      const term = await phone(running(REWIND_LIST), 40);
      expect(await sendTo(term, "claude", true)).toEqual({ sent: [], held: "cancel" });
      vi.useRealTimers();
      expect(await sendTo(term, "claude", false)).toEqual({ sent: [], held: "ask" });
    });

    it("leaves Enter to a question that comes up while it is typed", async () => {
      const term = await phone(running([BOX]), 40);
      vi.useFakeTimers();
      const sent: string[] = [];
      let at = performance.now();
      const input = (data: string) => {
        sent.push(data);
        at = performance.now();
        term.write(`\x1b[2J\x1b[H${PERMISSION.join("\r\n")}`);
      };
      const sending = submit(term, TEXT, "claude", input, () => at, false, false);
      await vi.advanceTimersByTimeAsync(35_000);
      await sending;
      expect(sent).toEqual([TYPED[0]]);
    });

    it.each([["close", SANDBOX_PANEL], ["cancel", EFFORT_PANEL]])(
      "isn't taken for a panel that Esc would %s",
      async (esc, rows) => {
        const term = await phone(running(rows), 40);
        expect((await sendTo(term, "claude", true)).held).toBe(esc);
        vi.useRealTimers();
        expect((await sendTo(term, "claude", false)).held).toBeUndefined();
      },
    );
  });
});
