// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CLAUDE_MOUSE_ON, openMouseTerminal } from "./mouseTerminal.fixtures";
import { steadyClicks } from "./steadyClicks";

let rig: ReturnType<typeof openMouseTerminal>;
let sent: string[];

const mouse = (type: "mousedown" | "mousemove" | "mouseup", x: number, y: number) => rig.mouse(type, x, y);

beforeEach(async () => {
  rig = openMouseTerminal({ width: 7, height: 14 });
  sent = rig.sent;
  steadyClicks(rig.term, rig.host);
  await rig.write(CLAUDE_MOUSE_ON);
});

afterEach(() => rig.dispose());

const CLICK = ["\x1b[<0;3;6M", "\x1b[<0;3;6m"];

describe("steadyClicks", () => {
  it.each([
    ["onto the next character", 75, [[21, 75]]],
    ["onto the next character and back", 75, [[21, 75], [20, 75]]],
    ["onto the row below", 82, [[20, 84]]],
    ["onto the row above", 71, [[20, 69]]],
  ])("reports a click whose pointer slips %s as one in place", (_where, start, moves) => {
    mouse("mousedown", 20, start);
    for (const [x, y] of moves) mouse("mousemove", x, y);
    const [x, y] = moves.at(-1)!;
    mouse("mouseup", x, y);
    expect(sent).toEqual(CLICK);
  });

  it("reports a drag from its press on, and its release where it ends", () => {
    mouse("mousedown", 20, 75);
    mouse("mousemove", 22, 75);
    expect(sent).toEqual(["\x1b[<0;3;6M"]);
    mouse("mousemove", 27, 75);
    mouse("mousemove", 30, 75);
    mouse("mouseup", 30, 75);
    expect(sent).toEqual(["\x1b[<0;3;6M", "\x1b[<32;4;6M", "\x1b[<32;5;6M", "\x1b[<0;5;6m"]);
  });

  it("reports a drag that comes back to its press as the drag it was", () => {
    mouse("mousedown", 20, 75);
    mouse("mousemove", 35, 75);
    mouse("mousemove", 21, 75);
    mouse("mouseup", 21, 75);
    expect(sent).toEqual(["\x1b[<0;3;6M", "\x1b[<32;6;6M", "\x1b[<32;4;6M", "\x1b[<0;4;6m"]);
  });

  it("starts over at the next press", () => {
    mouse("mousedown", 20, 75);
    mouse("mousemove", 70, 75);
    mouse("mouseup", 70, 75);
    sent.length = 0;
    mouse("mousedown", 20, 75);
    mouse("mousemove", 21, 75);
    mouse("mouseup", 21, 75);
    expect(sent).toEqual(CLICK);
  });

  it("leaves the pointer alone where a drag selects in lpm", () => {
    rig.term.options.mouseEventsRequireAlt = true;
    const seen: number[] = [];
    const note = (e: MouseEvent) => seen.push(e.clientX);
    document.addEventListener("mousemove", note);
    document.addEventListener("mouseup", note);
    mouse("mousedown", 20, 75);
    mouse("mousemove", 21, 75);
    mouse("mouseup", 22, 75);
    document.removeEventListener("mousemove", note);
    document.removeEventListener("mouseup", note);
    expect(seen).toEqual([21, 22]);
    expect(sent).toEqual([]);
  });
});
