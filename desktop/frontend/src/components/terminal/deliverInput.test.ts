import { afterEach, describe, expect, it, vi } from "vitest";
import { CODEX_NOTES } from "../../agentDialog.fixtures";
import type { DeliveryTarget } from "./deliverInput";

const writes: string[] = [];
const writtenAt: number[] = [];
let receiver: DeliveryTarget | null = null;

// Every write draws on the receiver once the write has returned, the way a live
// program's output arrives after its input. Stamping it during the write races
// the CR check on a slow machine and reads as a swallowed Enter.
vi.mock("../../terminal-io", () => ({
  sendTerminalInput: vi.fn(async (_id: string, data: string) => {
    writes.push(data);
    writtenAt.push(performance.now());
    const r = receiver;
    if (r) setTimeout(() => { r.lastOutputAt = performance.now(); }, 0);
  }),
}));

const toastError = vi.fn();
vi.mock("../../notifications/toast", () => ({ toast: { error: toastError } }));

const { deliverInput } = await import("./deliverInput");
const { useTerminalTargets } = await import("../../store/terminalTargets");

// A receiver whose screen shows `rows`, the way an agent's dialog is drawn.
function showing(rows: string[]): DeliveryTarget {
  const t = target(true);
  t.term = screen(rows, true);
  return t;
}

// The rows, then what was pasted, as the prompt it went into shows it.
function screen(rows: string[], bracketedPasteMode: boolean): DeliveryTarget["term"] {
  const prompt = () => (receiver ? writes.filter((w) => w !== "\r").join(" ").replace(/\x1b\[20[01]~/g, "") : "");
  const term = {
    modes: { bracketedPasteMode, sendFocusMode: bracketedPasteMode },
    rows: rows.length + 1,
    cols: 100,
    buffer: {
      active: {
        baseY: 0,
        length: rows.length + 1,
        getLine: (i: number) => ({ translateToString: () => rows[i] ?? prompt() }),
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
  writtenAt.length = 0;
  receiver = null;
});

describe("deliverInput", () => {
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
    await vi.waitFor(() => expect(t.delivering).toBe(false));
    expect(writes).toEqual(["\x1b[200~and the signup test\x1b[201~", "\r"]);
  });

  it("presses Enter again when nothing was drawn, but never on a question that came up", { timeout: 12_000 }, async () => {
    const still = target(true);
    receiver = null;
    deliverInput(still, "t1", "run the tests");
    await vi.waitFor(() => expect(still.delivering).toBe(false), 5000);
    expect(writes.filter((w) => w === "\r")).toHaveLength(3);

    writes.length = 0;
    const asked = target(true);
    receiver = null;
    deliverInput(asked, "t1", "run the tests");
    asked.term = showing(PERMISSION).term;
    receiver = null;
    await vi.waitFor(() => expect(asked.delivering).toBe(false), 5000);
    expect(writes).not.toContain("\r");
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
