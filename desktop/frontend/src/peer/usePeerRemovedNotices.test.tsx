// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  toast: vi.fn(),
  untold: [] as string[],
  heard: undefined as undefined | (() => void),
}));
vi.mock("../notifications/toast", () => ({ toast: h.toast }));
vi.mock("../../bridge/commands", () => ({
  TakePeerRemovals: () => Promise.resolve(h.untold.splice(0)),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_name: string, on: () => void) => {
    h.heard = on;
    return () => {};
  },
}));

import { usePeerRemovedNotices } from "./usePeerRemovedNotices";

let root: Root;

function Harness() {
  usePeerRemovedNotices();
  return null;
}

const said = () => h.toast.mock.calls.map(([title]) => title as string);

beforeEach(() => {
  h.toast.mockClear();
  h.untold = [];
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
});

it("says who removed this computer while lpm was closed", async () => {
  h.untold = ["Studio"];
  await act(async () => root.render(<Harness />));
  expect(said()).toEqual([expect.stringMatching(/^Studio removed this /)]);
});

it("says it once when it happens with lpm open", async () => {
  await act(async () => root.render(<Harness />));
  expect(said()).toEqual([]);
  h.untold = ["Studio"];
  await act(async () => h.heard?.());
  await act(async () => h.heard?.());
  expect(said()).toHaveLength(1);
});
