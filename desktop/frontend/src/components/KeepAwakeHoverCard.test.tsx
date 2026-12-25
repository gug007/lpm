// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../../bridge/commands", () => ({}));

import type { KeepAwakeSession } from "../hooks/useKeepAwakeSession";
import type { KeepAwakeState } from "../keepAwake";
import { KeepAwakeHoverCard } from "./KeepAwakeHoverCard";

let container: HTMLDivElement;
let root: Root;

const session = (patch: Partial<KeepAwakeState>): KeepAwakeSession => ({
  state: {
    supported: true,
    screenSupported: true,
    mode: "agents",
    active: true,
    agents: 2,
    endsIn: null,
    tailMinutes: 5,
    screen: true,
    battery: false,
    floor: 20,
    power: "awake",
    ...patch,
  },
  endsAt: null,
  error: null,
  set: vi.fn(),
  extend: vi.fn(),
  setPrefs: vi.fn(),
});
const show = (s: KeepAwakeSession) => act(() => root.render(<KeepAwakeHoverCard session={s} />));
const button = (name: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === name);

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("KeepAwakeHoverCard", () => {
  it("says it's paused on battery, without claiming it stays awake, and fixes it in one click", () => {
    const paused = session({ power: "battery" });
    show(paused);
    expect(container.textContent).toContain("Keep awake is paused");
    expect(container.textContent).not.toContain("Stays awake");
    act(() => button("Stay awake on battery")!.click());
    expect(paused.setPrefs).toHaveBeenCalledWith({ battery: true });
  });

  it("offers no battery button where battery isn't what paused it", () => {
    show(session({ power: "low" }));
    expect(container.textContent).toContain("Keep awake is paused");
    expect(button("Stay awake on battery")).toBeUndefined();
    show(session({}));
    expect(container.textContent).toContain("Kept awake");
    expect(button("Stay awake on battery")).toBeUndefined();
  });
});
