// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { usePalette } from "../../store/palette";
import type { TerminalViewHandle } from "../TerminalView";
import { usePaletteRequests } from "./usePaletteRequests";

const view = { createTerminal: vi.fn() };
const showTerminals = vi.fn();
const openSessions = vi.fn();
let root: Root;

function Project({ onScreen }: { onScreen: boolean }) {
  const ref = useRef(view as unknown as TerminalViewHandle);
  usePaletteRequests("web", onScreen, ref, showTerminals, openSessions);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  usePalette.setState({ request: null });
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("opens the past sessions over whatever the project shows", () => {
  act(() => root.render(<Project onScreen />));
  act(() => usePalette.getState().ask({ kind: "resume", project: "web" }));
  expect(openSessions).toHaveBeenCalledTimes(1);
  expect(showTerminals).not.toHaveBeenCalled();
  expect(usePalette.getState().request).toBeNull();
});

it("waits until the project is on screen", () => {
  act(() => root.render(<Project onScreen={false} />));
  act(() => usePalette.getState().ask({ kind: "resume", project: "web" }));
  expect(openSessions).not.toHaveBeenCalled();
  act(() => root.render(<Project onScreen />));
  expect(openSessions).toHaveBeenCalledTimes(1);
});

it("still opens a new terminal in the terminals", () => {
  act(() => root.render(<Project onScreen />));
  act(() => usePalette.getState().ask({ kind: "terminal", project: "web" }));
  expect(showTerminals).toHaveBeenCalledWith("terminal");
  expect(view.createTerminal).toHaveBeenCalled();
});
