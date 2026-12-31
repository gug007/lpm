// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KEEP_AWAKE_OFF } from "../../keepAwake.fixtures";

const mocks = vi.hoisted(() => ({ state: vi.fn() }));
vi.mock("../../hooks/useKeepAwakeSession", () => ({ useKeepAwakeSession: () => ({ state: mocks.state() }) }));

import { ShareAwakeNote } from "./ShareAwakeNote";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

const text = (state: object, connected = true) => {
  mocks.state.mockReturnValue({ ...KEEP_AWAKE_OFF, ...state });
  const share = { guests: [{ id: "g1", name: "Priya", connected }] } as never;
  act(() => root.render(<ShareAwakeNote share={share} slug={null} name="Your Mac" />));
  return container.textContent;
};

it("says that it stays awake only while somebody is there and it is held", () => {
  expect(text({ sharing: true, power: "awake" })).toBe("Your Mac stays awake while they’re here.");
  expect(text({ sharing: true, power: "awake" }, false)).toBe("");
  expect(text({ sharing: true, power: "battery" })).toBe("");
  expect(text({ sharing: false, power: "awake" })).toBe("");
});
