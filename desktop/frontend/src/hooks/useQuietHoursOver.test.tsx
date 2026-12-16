// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { plainText } from "../notifications/toastText";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  info: vi.fn(),
}));

vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    mocks.handlers.set(name, handler);
    return () => mocks.handlers.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { info: mocks.info } }));

import { useQuietHoursOver } from "./useQuietHoursOver";

let root: Root;

function Harness() {
  useQuietHoursOver();
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => act(() => root.unmount()));

const over = (payload: unknown) => mocks.handlers.get("quiet-hours-over")!(payload);

it("shows what quiet hours held until it's closed", () => {
  over({ title: "2 notifications from quiet hours", lines: ["Web: Finished.", "CI failed: main"] });
  const [title, options] = mocks.info.mock.calls[0];
  expect(title).toBe("2 notifications from quiet hours");
  expect(options.duration).toBe(Infinity);
  expect(options.description.map(plainText)).toEqual(["Web: Finished.", "CI failed: main"]);
});

it("says nothing without a title", () => {
  over({});
  expect(mocks.info).not.toHaveBeenCalled();
});
