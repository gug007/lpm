// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendTerminalInput = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../terminal-io", () => ({ sendTerminalInput }));

import { ESC_ESC_MS, useEscEscStop } from "./useEscEscStop";

let root: Root;
let press: (working: boolean) => void;
let now = 0;

function Harness() {
  press = useEscEscStop("t1");
  return null;
}

beforeEach(() => {
  now = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  sendTerminalInput.mockClear();
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe("useEscEscStop", () => {
  it("stops a working agent on the second Esc", () => {
    press(true);
    expect(sendTerminalInput).not.toHaveBeenCalled();
    now += 200;
    press(true);
    expect(sendTerminalInput).toHaveBeenCalledExactlyOnceWith("t1", "\x1b");
  });

  it("takes two Escs that come too far apart as two first presses", () => {
    press(true);
    now += ESC_ESC_MS;
    press(true);
    expect(sendTerminalInput).not.toHaveBeenCalled();
    now += 100;
    press(true);
    expect(sendTerminalInput).toHaveBeenCalledOnce();
  });

  it("sends nothing while the agent isn't working", () => {
    press(false);
    now += 100;
    press(false);
    expect(sendTerminalInput).not.toHaveBeenCalled();
  });

  it("needs a fresh pair after a stop", () => {
    press(true);
    now += 100;
    press(true);
    now += 100;
    press(true);
    expect(sendTerminalInput).toHaveBeenCalledOnce();
  });
});
