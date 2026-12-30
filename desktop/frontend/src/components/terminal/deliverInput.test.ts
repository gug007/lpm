import { afterEach, describe, expect, it, vi } from "vitest";
import { CODEX_NOTES } from "../../agentDialog.fixtures";
import type { DeliveryTarget } from "./deliverInput";

const writes: string[] = [];
const writtenAt: number[] = [];
let receiver: DeliveryTarget | null = null;

// Every write draws on the receiver once the write has returned, the way a live
// program's output arrives after its input. Stamping it during the write races
// the CR check on a slow machine and reads as a swallowed Enter.
const entersAgain: boolean[] = [];
const CTRL_ENTER = vi.hoisted(() => "\x1b[13;5u");
let quitsBeforeEnter = false;
vi.mock("../../terminal-io", () => {
  const sendTerminalInput = vi.fn(async (_id: string, data: string) => {
    writes.push(data);
    writtenAt.push(performance.now());
    const r = receiver;
    if (r) setTimeout(() => { r.lastOutputAt = performance.now(); }, 0);
  });
  const sendMessageEnter = (id: string, again: boolean, now = false) => {
    entersAgain.push(again);
    if (quitsBeforeEnter) return Promise.reject("The agent has exited. Open the tab to reply.");
    return sendTerminalInput(id, now ? CTRL_ENTER : "\r");
  };
  return { sendTerminalInput, sendMessageEnter };
});

const toastError = vi.fn();
vi.mock("../../notifications/toast", () => ({ toast: { error: toastError } }));

const { deliverInput } = await import("./deliverInput");
const { useTerminalTargets } = await import("../../store/terminalTargets");
const { noteAgentGone, noteAgentStarting, noteAgentTyped, notePastesMarked } = await import("../../agentStarting");
const { activePrompt, forgetComposerDraft } = await import("../../store/composerDrafts");
const { applyTerminalCommandEvent } = await import("../../store/terminalCommands");

// A receiver whose screen shows `rows`, the way an agent's dialog is drawn.
function showing(rows: string[], faint = -1): DeliveryTarget {
  const t = target(true);
  t.term = screen(rows, true, faint);
  return t;
}

// The rows, or with none, what was pasted, as the prompt it went into shows it.
function screen(rows: string[], bracketedPasteMode: boolean, faint = -1): DeliveryTarget["term"] {
  const prompt = () => (receiver && !rows.length ? writes.filter((w) => w !== "\r").join(" ").replace(/\x1b\[20[01]~/g, "") : "");
  const term = {
    modes: { bracketedPasteMode, sendFocusMode: bracketedPasteMode },
    rows: rows.length + 1,
    cols: 100,
    buffer: {
      active: {
        baseY: 0,
        length: rows.length + 1,
        getNullCell: () => undefined,
        getLine: (i: number) => {
          const text = rows[i] ?? prompt();
          return {
            length: text.length,
            translateToString: () => text,
            getCell: (x: number) => ({
              getWidth: () => 1,
              getChars: () => text[x],
              getFgColorMode: () => 0,
              getFgColor: () => -1,
              isDim: () => i === faint,
              isInverse: () => false,
            }),
          };
        },
      },
    },
  };
  return term as unknown as DeliveryTarget["term"];
}

const PERMISSION = [
  " touch notes.txt",
  " Do you want to proceed?",
  " ❯ 1. Yes",
  "   2. Yes, and always allow access to /work/shop from this project",
  "   3. No",
  " Esc to cancel · Tab to amend",
];
const PLAN = [
  "   Would you like to proceed?",
  "   ❯ 1. Yes, and use auto mode",
  "     2. Yes, manually approve edits",
  "     3. Tell Claude what to change",
  "        shift+tab to approve with this feedback",
];
const QUESTION = [
  "Which color should the button be?",
  "❯ 1. Red",
  "  2. Blue",
  "  3. Type something.",
  "Enter to select · ↑/↓ to navigate · Esc to cancel",
];

// A numbered message just sent, above the prompt it was sent from.
const SENT_LIST = [
  "❯ 1. Fix the login test",
  "  2. Fix the logout test",
  "",
  "✽ Mulling…",
  "❯ ",
  "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt",
];

function target(bracketedPasteMode: boolean): DeliveryTarget {
  receiver = { term: screen([], bracketedPasteMode), sessionDead: false, lastOutputAt: 0, delivering: false };
  return receiver;
}

afterEach(() => {
  writes.length = 0;
  entersAgain.length = 0;
  quitsBeforeEnter = false;
  writtenAt.length = 0;
  receiver = null;
  toastError.mockClear();
  for (const id of ["t9", "cl"]) forgetComposerDraft(id);
});

describe("deliverInput", () => {
  it("holds a prompt for an agent still starting until it reads the terminal", async () => {
    const t = target(false);
    noteAgentStarting("t9", "claude --session-id a");
    expect(deliverInput(t, "t9", "Fix the cart")).toBe(true);
    expect(deliverInput(t, "t9", "And the prices")).toBe(false);
    noteAgentTyped("t9");
    await new Promise((r) => setTimeout(r, 60));
    expect(writes).toEqual([]);

    Object.assign(t.term.modes, { bracketedPasteMode: true });
    notePastesMarked("t9");
    await new Promise((r) => setTimeout(r, 200));
    expect(writes).toEqual([]);

    const rule = "─".repeat(40);
    t.term = showing([rule, "❯ ", rule]).term;
    receiver = t;
    await vi.waitFor(() => expect(writes).toEqual(["\x1b[200~Fix the cart\x1b[201~"]));
    t.term = showing([rule, "❯ Fix the cart", rule]).term;
    receiver = t;
    await vi.waitFor(() => expect(writes.at(-1)).toBe("\r"));
    t.term = showing([rule, "❯ ", rule]).term;
    receiver = t;
    await vi.waitFor(() => expect(t.delivering).toBe(false));
  });

  it("keeps a prompt out of the shell when its agent couldn't start", async () => {
    const t = target(true);
    noteAgentStarting("t9", "claude --session-id a");
    noteAgentTyped("t9");
    expect(deliverInput(t, "t9", "rm the old files")).toBe(true);
    applyTerminalCommandEvent({ id: "t9", command: "claude --session-id a", at: 1 });
    applyTerminalCommandEvent({ id: "t9", code: 127, at: 2 });
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writes).toEqual([]);
    expect(activePrompt("t9")?.text).toBe("rm the old files");
    expect(toastError).toHaveBeenCalledWith("The agent didn't start", expect.anything());
  });

  it("puts a prompt back when the agent opens with a question", async () => {
    const t = target(true);
    noteAgentStarting("t9", "claude --session-id a");
    noteAgentTyped("t9");
    applyTerminalCommandEvent({ id: "t9", command: "claude --session-id a", at: 1 });
    expect(deliverInput(t, "t9", "Fix the cart\n  and  the prices")).toBe(true);
    t.term = showing(PERMISSION).term;
    receiver = t;
    notePastesMarked("t9");
    await vi.waitFor(() => expect(t.delivering).toBe(false), 3000);
    expect(writes).toEqual([]);
    expect(activePrompt("t9")?.text).toBe("Fix the cart\n  and  the prices");
    expect(toastError).toHaveBeenCalledExactlyOnceWith("Answer the question first", expect.anything());
  });

  it("puts a prompt back when the terminal ends before its agent starts", async () => {
    const t = target(false);
    noteAgentStarting("t9", "claude");
    expect(deliverInput(t, "t9", "Fix the cart")).toBe(true);
    t.sessionDead = true;
    noteAgentGone("t9");
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writes).toEqual([]);
    expect(activePrompt("t9")?.text).toBe("Fix the cart");
  });

  it("keeps a prompt out of the shell of an agent that quit as it came up", async () => {
    const t = target(true);
    noteAgentStarting("t9", "codex");
    noteAgentTyped("t9");
    applyTerminalCommandEvent({ id: "t9", command: "codex", at: 1 });
    expect(deliverInput(t, "t9", "rm the old files")).toBe(true);
    notePastesMarked("t9");
    applyTerminalCommandEvent({ id: "t9", code: 1, at: 2 });
    await vi.waitFor(() => expect(t.delivering).toBe(false), 3000);
    expect(writes).toEqual([]);
    expect(activePrompt("t9")?.text).toBe("rm the old files");
  });

  it("gives a plain shell the line and its Enter in one write", () => {
    expect(deliverInput(target(false), "t1", "ls")).toBe(true);
    expect(writes).toEqual(["ls\r"]);
  });

  it("pastes into an agent's prompt, then presses Enter on its own", async () => {
    const t = target(true);
    expect(deliverInput(t, "peer-ab12cd34-t1", "Where would a discount code fit in?")).toBe(true);
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writes).toEqual(["\x1b[200~Where would a discount code fit in?\x1b[201~", "\r"]);
  });

  it("leaves a pause before the Enter, which Gemini would take as part of the paste", async () => {
    const t = target(true);
    deliverInput(t, "t1", "Which file starts the docs site?");
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writtenAt[1] - writtenAt[0]).toBeGreaterThan(50);
  });

  it("gives a shell that takes pastes its Enter right away", async () => {
    const t = target(true);
    Object.assign(t.term.modes, { sendFocusMode: false });
    deliverInput(t, "t1", "npm test");
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writtenAt[1] - writtenAt[0]).toBeLessThan(50);
  });

  it("waits for the text itself, not any redraw, and longer for an agent that draws slowly", async () => {
    const t = target(true);
    const rows = ["> Type your message", ""];
    t.term = screen(rows, true);
    Object.assign(t.term, { rows: rows.length });
    setTimeout(() => rows.splice(0, 2, "> Fix the login page and", "  its test"), 120);
    deliverInput(t, "t1", "Fix the login page and its test");
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writtenAt[1] - writtenAt[0]).toBeGreaterThan(330);
  });

  it("waits for the last words after an image too, which Codex draws late on Windows", async () => {
    const t = target(true);
    const rows = ["› "];
    t.term = screen(rows, true);
    receiver = null;
    const draw = (row: string) => {
      rows[0] = row;
      t.lastOutputAt = performance.now();
    };
    const parts = ["check", ' "/tmp/shot.png" ', "against the header"];
    expect(deliverInput(t, "t1", parts)).toBe(true);
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    setTimeout(() => draw("› check"), 5);
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    setTimeout(() => draw("› check[Image #1]"), 5);
    await vi.waitFor(() => expect(writes).toHaveLength(3));
    setTimeout(() => (t.lastOutputAt = performance.now()), 5);
    let drawnAt = 0;
    setTimeout(() => {
      draw("› check[Image #1] against the header");
      drawnAt = performance.now();
    }, 400);
    await vi.waitFor(() => expect(writes).toHaveLength(4), 3000);
    expect(writes[3]).toBe("\r");
    expect(drawnAt).toBeGreaterThan(0);
    expect(writtenAt[3] - drawnAt).toBeGreaterThanOrEqual(55);
    t.lastOutputAt = performance.now();
    await vi.waitFor(() => expect(t.delivering).toBe(false));
  });

  it("holds a message back while a permission prompt would take its Enter as Yes", () => {
    expect(deliverInput(showing(PERMISSION), "t1", "wait, use another name")).toBe(false);
    expect(writes).toEqual([]);
    expect(toastError).toHaveBeenCalledWith("Answer the question first", expect.objectContaining({ duration: 5000 }));
  });

  it("holds it back with Codex's notes open, where Enter submits the highlighted answer too", () => {
    expect(deliverInput(showing(CODEX_NOTES), "t1", "wait, use another color")).toBe(false);
    expect(writes).toEqual([]);
  });

  it("holds it back from a question with a box of its own, and from a plan, whose Enter would approve it", () => {
    expect(deliverInput(showing(QUESTION), "t1", "green")).toBe(false);
    expect(deliverInput(showing(PLAN), "t1", "Use goodbye instead")).toBe(false);
    expect(writes).toEqual([]);
  });

  it("sends again after a numbered message, which only looks like a question", async () => {
    const t = showing(SENT_LIST);
    expect(deliverInput(t, "t1", "and the signup test")).toBe(true);
    t.term = showing(SENT_LIST.with(4, "❯ and the signup test")).term;
    receiver = t;
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writes).toEqual(["\x1b[200~and the signup test\x1b[201~", "\r"]);
  });

  const enters = () => writes.filter((w) => w === "\r").length;

  it("presses Enter again when it drew nothing, but never on a question that came up", { timeout: 12_000 }, async () => {
    const still = target(true);
    receiver = null;
    deliverInput(still, "t1", "run the tests");
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    still.lastOutputAt = performance.now();
    await vi.waitFor(() => expect(still.delivering).toBe(false), 5000);
    expect(enters()).toBe(3);
    expect(entersAgain).toEqual([false, true, true]);

    writes.length = 0;
    const asked = target(true);
    deliverInput(asked, "t1", "run the tests");
    asked.term = showing(PERMISSION).term;
    receiver = asked;
    await vi.waitFor(() => expect(asked.delivering).toBe(false), 5000);
    expect(enters()).toBe(0);
  });

  it("presses Enter once when the message never shows: a question may be up unseen", async () => {
    const t = target(true);
    receiver = null;
    deliverInput(t, "t1", "run the tests");
    await vi.waitFor(() => expect(t.delivering).toBe(false), 5000);
    expect(enters()).toBe(1);
  });

  it("gives a page running behind the time to draw what Enter did", async () => {
    const late = 700;
    const t = target(true);
    receiver = null;
    const drawn = (n: number) =>
      vi.waitFor(() => expect(writes).toHaveLength(n), 5000).then(() => {
        setTimeout(() => { t.lastOutputAt = performance.now(); }, late);
      });
    deliverInput(t, "t1", "run the tests");
    await drawn(1);
    await drawn(2);
    await vi.waitFor(() => expect(t.delivering).toBe(false), 5000);
    expect(enters()).toBe(1);
  });

  // Claude busy starting takes the body and its Enter in one read, and the Enter
  // becomes part of the body.
  it("presses Enter once Claude's box holds the message, and again while it still does", async () => {
    const rule = "─".repeat(40);
    const t = showing([]);
    const draw = (row: string) => {
      t.term = showing(["Claude Code", rule, row, rule, "  ? for shortcuts"]).term;
      receiver = t;
    };
    draw("❯ ");
    deliverInput(t, "t1", "Help me style the button");
    await new Promise((r) => setTimeout(r, 120));
    expect(enters()).toBe(0);

    draw("❯ Help me style the button");
    await vi.waitFor(() => expect(enters()).toBe(1));
    await vi.waitFor(() => expect(enters()).toBe(2), 2000);
    draw("❯ ");
    await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
    expect(enters()).toBe(2);
  });

  it("doesn't press Enter again on the prompt Claude suggests in its empty box", async () => {
    const rule = "─".repeat(40);
    const t = showing(["Claude Code", rule, "❯ Try \"fix the tests\"", rule], 2);
    deliverInput(t, "t1", "Help me style the button");
    t.term = showing([rule, "❯ Help me style the button", rule]).term;
    receiver = t;
    await vi.waitFor(() => expect(writes).toContain("\r"));
    t.term = showing([rule, "❯ Now fix the footer", rule], 1).term;
    receiver = t;
    await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
    expect(enters()).toBe(1);
  });

  it("presses no more Enter once Claude has quit, though its box is still on the screen", async () => {
    const rule = "─".repeat(40);
    const t = showing([rule, "❯ ", rule]);
    deliverInput(t, "t1", "/exit");
    await vi.waitFor(() => expect(writes).toContain("\x1b[200~/exit\x1b[201~"));
    const left = showing([rule, "❯ /exit", rule, "  accept edits on", "storefront %"]).term;
    t.term = left;
    receiver = t;
    await vi.waitFor(() => expect(writes).toContain("\r"));
    Object.assign(left.modes, { sendFocusMode: false });
    await vi.waitFor(() => expect(t.delivering).toBe(false), 3000);
    expect(enters()).toBe(1);
  });

  it("has Claude set a draft in its box aside, so it doesn't go out with the message", async () => {
    const rule = "─".repeat(40);
    const draw = (row: string) => {
      t.term = showing([rule, row, rule]).term;
      receiver = t;
    };
    const tab = { id: "cl", label: "A", emoji: "", historyKey: "h", agent: "claude" };
    useTerminalTargets.getState().setProjectTargets("web", [tab]);
    const t = showing([rule, "❯ Delete the old prices", rule]);
    deliverInput(t, "cl", "How many are there?");
    await vi.waitFor(() => expect(writes).toEqual(["\x13"]));
    draw("❯ ");
    await vi.waitFor(() => expect(writes).toEqual(["\x13", "\x1b[200~How many are there?\x1b[201~"]));
    draw("❯ How many are there?");
    await vi.waitFor(() => expect(writes.at(-1)).toBe("\r"));
    draw("❯ Delete the old prices");
    await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
    expect(enters()).toBe(1);
    useTerminalTargets.getState().clearProject("web");
  });

  describe("into Claude's terminal left in another state", () => {
    const rule = "─".repeat(40);
    const box = (row: string) => [rule, row, rule];
    const view = ["⏺ Done", rule, "  Showing detailed transcript · ctrl+o to toggle · ctrl+e to show all"];
    const tab = { id: "cl", label: "A", emoji: "", historyKey: "h", agent: "claude" };
    const draw = (t: DeliveryTarget, rows: string[]) => {
      t.term = showing(rows).term;
      receiver = t;
    };
    const PASTED = "\x1b[200~say hi\x1b[201~";
    afterEach(() => useTerminalTargets.getState().clearProject("web"));

    const sent = async (t: DeliveryTarget) => {
      draw(t, box("❯ say hi"));
      await vi.waitFor(() => expect(writes.at(-1)).toBe("\r"));
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
    };

    it("leaves shell mode, where the message would run as a command", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(box("!"));
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual(["\x7f"]));
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(writes).toEqual(["\x7f", PASTED]));
      await sent(t);
    });

    afterEach(() => applyTerminalCommandEvent({ id: "cl", command: "claude", at: 3 }));

    const backInField = async (t: DeliveryTarget) => {
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(activePrompt("cl")?.text).toBe("say hi");
      expect(toastError).toHaveBeenCalledOnce();
    };

    it("presses Ctrl+Enter for a message Claude is to take at once", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(box("❯ "));
      deliverInput(t, "cl", "say hi", true);
      await vi.waitFor(() => expect(writes).toEqual([PASTED]));
      draw(t, box("❯ say hi"));
      await vi.waitFor(() => expect(writes).toEqual([PASTED, CTRL_ENTER]));
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, CTRL_ENTER]);
    });

    it("presses a plain Enter in the end when Ctrl+Enter leaves the message in the box", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(box("❯ "));
      deliverInput(t, "cl", "say hi", true);
      await vi.waitFor(() => expect(writes).toEqual([PASTED]));
      draw(t, box("❯ say hi"));
      await vi.waitFor(() => expect(writes.at(-1)).toBe("\r"), 4000);
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes.slice(0, 2)).toEqual([PASTED, CTRL_ENTER]);
      expect(enters()).toBe(1);
    });

    it("presses a plain Enter for another agent, where Ctrl+Enter means something else", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [{ ...tab, agent: "codex" }]);
      const t = target(true);
      deliverInput(t, "cl", "say hi", true);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, "\r"]);
    });

    it("presses a plain Enter in a tab whose Claude has quit, where Ctrl+Enter would be typed", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      applyTerminalCommandEvent({ id: "cl", command: "claude", at: 1 });
      applyTerminalCommandEvent({ id: "cl", code: 0, at: 2 });
      const t = target(true);
      deliverInput(t, "cl", "say hi", true);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, "\r"]);
    });

    it("presses a plain Enter in a quit Claude's tab whose shell doesn't tell it's back", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = target(true);
      Object.assign(t.term.modes, { sendFocusMode: false });
      deliverInput(t, "cl", "say hi", true);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, "\r"]);
    });

    it("knows Claude by its box in a terminal no project's view holds", async () => {
      const t = showing(box("❯ "));
      deliverInput(t, "shared", "say hi", true);
      await vi.waitFor(() => expect(writes).toEqual([PASTED]));
      draw(t, box("❯ say hi"));
      await vi.waitFor(() => expect(writes).toEqual([PASTED, CTRL_ENTER]));
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, CTRL_ENTER]);
    });

    it("presses a plain Enter in such a terminal while no Claude box is up", async () => {
      const t = target(true);
      deliverInput(t, "shared", "say hi", true);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).toEqual([PASTED, "\r"]);
    });

    it("presses a plain Enter when the message took too long to show, as it goes once", async () => {
      vi.useFakeTimers();
      try {
        useTerminalTargets.getState().setProjectTargets("web", [tab]);
        const t = showing(box("❯ "));
        deliverInput(t, "cl", "say hi", true);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(t.delivering).toBe(false);
        expect(writes).toEqual([PASTED, "\r"]);
      } finally {
        vi.useRealTimers();
      }
    });

    it("gives the message back when the Mac finds the agent gone at the Enter", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      quitsBeforeEnter = true;
      const t = showing(box("❯ "));
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual([PASTED]));
      draw(t, box("❯ say hi"));
      await backInField(t);
      expect(writes).toEqual([PASTED]);
    });

    it("drops the message instead of pressing Enter once the shell has the tab", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(box("❯ "));
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual([PASTED]));
      applyTerminalCommandEvent({ id: "cl", command: "claude", at: 1 });
      applyTerminalCommandEvent({ id: "cl", code: 137, at: 2 });
      draw(t, box("❯ say hi"));
      await backInField(t);
      expect(writes).toEqual([PASTED, "\x03\x15\x07"]);
      expect(entersAgain).toEqual([]);
    });

    it("leaves the detailed view, then sets aside the draft it covered", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(view);
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual(["\x0f"]));
      draw(t, box("❯ Delete the old prices"));
      await vi.waitFor(() => expect(writes).toEqual(["\x0f", "\x13"]));
      draw(t, box("❯ "));
      await vi.waitFor(() => expect(writes).toEqual(["\x0f", "\x13", PASTED]));
      await sent(t);
    });

    it("puts Codex's draft away, and leaves an empty box alone, where the key would stop it", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [{ ...tab, agent: "codex" }]);
      const codex = (row: string, hint = "") => ["› say hi", "• Hi!", "", row, "", "  GPT-6.3 medium · /shop", hint];
      const t = showing(codex("› Delete the old prices", "  tab to queue message"));
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual(["\x03"]));
      draw(t, codex("› Ask Codex to do anything", "  ← for agents · ? for shortcuts"));
      await vi.waitFor(() => expect(writes).toEqual(["\x03", PASTED, "\r"]), 3000);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      writes.length = 0;
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes[0]).toBe(PASTED));
      await vi.waitFor(() => expect(t.delivering).toBe(false), 2000);
      expect(writes).not.toContain("\x03");
    });

    it("presses no key to clear a box Claude left on the screen when it quit", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing([...box("❯ Delete the old prices"), "storefront %"]);
      Object.assign(t.term.modes, { sendFocusMode: false });
      deliverInput(t, "cl", "ls");
      await vi.waitFor(() => expect(t.delivering).toBe(false), 3000);
      expect(writes[0]).toBe("\x1b[200~ls\x1b[201~");
    });

    it("types nothing into a question the detailed view covered", async () => {
      useTerminalTargets.getState().setProjectTargets("web", [tab]);
      const t = showing(view);
      deliverInput(t, "cl", "say hi");
      await vi.waitFor(() => expect(writes).toEqual(["\x0f"]));
      draw(t, PERMISSION);
      await vi.waitFor(() => expect(t.delivering).toBe(false), 3000);
      expect(writes).toEqual(["\x0f"]);
      expect(toastError).toHaveBeenCalledWith("Answer the question first", expect.anything());
      expect(activePrompt("cl")?.text).toBe("say hi");
    });
  });

  it("sends past a numbered draft in the box, which only looks like a question", async () => {
    const rule = "─".repeat(40);
    const t = showing([rule, "❯ 1. Fix the rounding", "  2. Add a test for it", rule, "  accept edits on"]);
    expect(deliverInput(t, "t1", "say hi")).toBe(true);
    await vi.waitFor(() => expect(writes[0]).toBe("\x1b[200~say hi\x1b[201~"));
    t.sessionDead = true;
    await vi.waitFor(() => expect(t.delivering).toBe(false), 5000);
  });

  it("keeps Claude from taking a backslash before Enter as a line break", async () => {
    const list = (agent: string) =>
      useTerminalTargets.getState().setProjectTargets("web", [{ id: "c1", label: "A", emoji: "", historyKey: "h", agent }]);
    for (const [agent, end] of [["claude", " "], ["codex", ""]]) {
      list(agent);
      writes.length = 0;
      const t = target(true);
      deliverInput(t, "c1", "It is in C:\\work\\");
      await vi.waitFor(() => expect(t.delivering).toBe(false));
      expect(writes).toEqual([`\x1b[200~It is in C:\\work\\${end}\x1b[201~`, "\r"]);
    }
    useTerminalTargets.getState().clearProject("web");
  });

  describe("into OpenCode", () => {
    const list = (agent: string) =>
      useTerminalTargets.getState().setProjectTargets("web", [{ id: "oc", label: "A", emoji: "", historyKey: "h", agent }]);
    afterEach(() => useTerminalTargets.getState().clearProject("web"));

    it("ends a prompt on a space where its last word would list files", async () => {
      list("opencode");
      const t = target(true);
      deliverInput(t, "oc", "Look at @src/cart.ts");
      await vi.waitFor(() => expect(t.delivering).toBe(false));
      expect(writes).toEqual(["\x1b[200~Look at @src/cart.ts \x1b[201~", "\r"]);
      writes.length = 0;
      list("claude");
      deliverInput(t, "oc", "Look at @src/cart.ts");
      await vi.waitFor(() => expect(t.delivering).toBe(false));
      expect(writes[0]).toBe("\x1b[200~Look at @src/cart.ts\x1b[201~");
    });

    it("holds a message back while it asks for a permission", () => {
      const rows = [
        "  ┃  △ Permission required",
        "  ┃  $ touch notes.txt",
        "  ┃",
        "  ┃   Allow once   Always allow   Reject      ctrl+f fullscreen  ⇆ select  enter confirm",
      ];
      list("opencode");
      expect(deliverInput(showing(rows), "oc", "wait, use another name")).toBe(false);
      expect(writes).toEqual([]);
    });
  });

  it("refuses a send while one is still going, and once the tab has ended", () => {
    const busy = target(true);
    busy.delivering = true;
    expect(deliverInput(busy, "t1", "again")).toBe(false);
    const ended = target(true);
    ended.sessionDead = true;
    expect(deliverInput(ended, "t1", "hello")).toBe(false);
    expect(writes).toEqual([]);
  });
});
