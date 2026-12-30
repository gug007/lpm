// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Terminal } from "@xterm/xterm";
import { holdMouseModesWhileDragging } from "./holdMouseModesWhileDragging";
import { CLAUDE_MOUSE_ON, openMouseTerminal } from "./mouseTerminal.fixtures";

const CELL = 10;
const cellPoint = (col: number, row: number) => ({ clientX: col * CELL + 5, clientY: row * CELL + 5 });

let rig: ReturnType<typeof openMouseTerminal>;
let term: Terminal;
let host: HTMLElement;
let sent: string[];

const write = (data: string) => rig.write(data);

function mouse(type: "mousedown" | "mousemove" | "mouseup", col: number, row: number) {
  const { clientX, clientY } = cellPoint(col, row);
  rig.mouse(type, clientX, clientY);
}

async function dragWithResendMidway() {
  await write(CLAUDE_MOUSE_ON);
  sent.length = 0;
  mouse("mousedown", 2, 5);
  await write(CLAUDE_MOUSE_ON);
  mouse("mousemove", 6, 5);
  mouse("mousemove", 10, 6);
  mouse("mouseup", 10, 6);
}

const drags = () => sent.filter((d) => /^\x1b\[<32;/.test(d));

beforeEach(() => {
  rig = openMouseTerminal({ width: CELL, height: CELL });
  ({ term, host, sent } = rig);
});

afterEach(() => rig.dispose());

describe("holdMouseModesWhileDragging", () => {
  it("keeps a drag reported when the app re-sends its mouse modes mid-drag", async () => {
    holdMouseModesWhileDragging(term, host);
    await dragWithResendMidway();
    expect(sent[0]).toBe("\x1b[<0;3;6M");
    expect(drags()).toEqual(["\x1b[<32;7;6M", "\x1b[<32;11;7M"]);
    expect(sent.at(-1)).toBe("\x1b[<0;11;7m");
  });

  it("writes nothing on release when the re-send changed nothing", async () => {
    holdMouseModesWhileDragging(term, host);
    await dragWithResendMidway();
    const writes = vi.spyOn(term, "write");
    await write("");
    expect(writes.mock.calls.map((c) => c[0])).toEqual([""]);
    expect(term.modes.mouseTrackingMode).toBe("any");
  });

  it("applies a real protocol switch once the button is released", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    await write("\x1b[?1002h");
    expect(term.modes.mouseTrackingMode).toBe("any");
    mouse("mouseup", 2, 5);
    await write("");
    await write("");
    expect(term.modes.mouseTrackingMode).toBe("drag");
  });

  it("stops reporting at once when the app turns tracking off mid-drag", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    sent.length = 0;
    mouse("mousedown", 2, 5);
    await write("\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l");
    expect(term.modes.mouseTrackingMode).toBe("none");
    mouse("mousemove", 6, 5);
    mouse("mouseup", 6, 5);
    await write("");
    await write("");
    expect(sent).toEqual(["\x1b[<0;3;6M"]);
    expect(term.modes.mouseTrackingMode).toBe("none");
  });

  it("keeps the latest of an off and an on sent during one drag", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    await write("\x1b[?1003h\x1b[?1003l");
    mouse("mouseup", 2, 5);
    await write("");
    await write("");
    expect(term.modes.mouseTrackingMode).toBe("none");

    mouse("mousedown", 2, 5);
    await write("\x1b[?1003l\x1b[?1000h");
    mouse("mouseup", 2, 5);
    await write("");
    await write("");
    expect(term.modes.mouseTrackingMode).toBe("vt200");
  });

  it("lets output that arrived before the release keep the last word", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    await write("\x1b[?1002h");
    term.write("\x1b[?1003l");
    mouse("mouseup", 2, 5);
    await write("");
    await write("");
    expect(term.modes.mouseTrackingMode).toBe("none");
  });

  it("lets mode changes through when no button is held", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    await write("\x1b[?1000h");
    expect(term.modes.mouseTrackingMode).toBe("vt200");
  });

  it("holds nothing for a right-click or once a ctrl-click opens a context menu", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    const screen = term.element!.querySelector(".xterm-screen")!;
    screen.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 2, buttons: 2, ...cellPoint(2, 5) }));
    await write("\x1b[?1000h");
    expect(term.modes.mouseTrackingMode).toBe("vt200");

    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    window.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    await write("");
    await write("\x1b[?1000h");
    expect(term.modes.mouseTrackingMode).toBe("vt200");
  });

  it("leaves mixed and non-mouse modes alone", async () => {
    holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    await write("\x1b[?1000;1006h\x1b[?25l\x1b[?2004h");
    expect(term.modes.mouseTrackingMode).toBe("vt200");
    expect(term.modes.showCursor).toBe(false);
    expect(term.modes.bracketedPasteMode).toBe(true);
  });

  it("stops holding and changes nothing once disposed mid-drag", async () => {
    const hold = holdMouseModesWhileDragging(term, host);
    await write(CLAUDE_MOUSE_ON);
    mouse("mousedown", 2, 5);
    await write("\x1b[?1002h");
    hold.dispose();
    mouse("mouseup", 2, 5);
    await write("");
    await write("");
    expect(term.modes.mouseTrackingMode).toBe("any");
    await write("\x1b[?1000h");
    expect(term.modes.mouseTrackingMode).toBe("vt200");
  });
});
