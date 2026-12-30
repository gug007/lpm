// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  awake: { mode: "off", endsIn: null as number | null, power: "idle", supported: true, battery: true, floor: 20 },
  changed: null as ((s: unknown) => void) | null,
  alias: null as string | null,
}));
vi.mock("../../../bridge/commands", () => ({
  KeepAwakeState: async () => world.awake,
  KeepAwakeSet: async (_mode: string, minutes: number) => {
    world.awake = { ...world.awake, mode: "timed", endsIn: minutes * 60_000, power: "awake" };
    world.changed?.(world.awake);
    return world.awake;
  },
  KeepAwakeLid: async () => ({ lid: "sleeps", onPower: true }),
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (s: unknown) => void) => {
    if (name === "keep-awake-changed") world.changed = cb;
    return () => {};
  },
}));
vi.mock("../../notifications/toast", () => ({ toast: { warning: vi.fn(), error: vi.fn() } }));
vi.mock("../../hooks/usePeerAlias", () => ({ usePeerAlias: () => world.alias }));
vi.mock("../../machineWords", () => ({ MACHINE: { thisMachine: "this Mac", ThisMachine: "This Mac" } }));

import { useLimitAwake } from "../../sendLater/limitAwake";
import { LimitAwakeNote } from "./LimitAwakeNote";

let host: HTMLDivElement;
let root: Root;

async function render(inMinutes: number) {
  const now = Date.now();
  await act(async () => {
    root.render(
      <LimitAwakeNote projectName="api" id="s1" at={now + inMinutes * 60_000} now={now}>
        No other account has room.
      </LimitAwakeNote>,
    );
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  world.awake = { mode: "off", endsIn: null, power: "idle", supported: true, battery: true, floor: 20 };
  world.alias = null;
  useLimitAwake.setState({ held: {} });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("says what a reset far off needs, and that it's held once it is", async () => {
  await render(210);
  expect(host.textContent).toBe("Needs this Mac awake, with lpm openKeep awake until then");
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).toBe("This Mac stays awake until then. Keep lpm and the lid open.");
  expect(host.querySelector("button")).toBeNull();
});

it("keeps the bar's own line for a reset close by, or one already covered", async () => {
  await render(20);
  expect(host.textContent).toBe("No other account has room.");
  await act(async () => world.changed?.({ ...world.awake, mode: "always", power: "awake" }));
  await render(210);
  expect(host.textContent).toBe("No other account has room.");
});

it("names the other computer too, and offers nothing where nothing can hold", async () => {
  world.alias = "Mini";
  world.awake.supported = false;
  await render(210);
  expect(host.textContent).toBe("Needs this Mac and Mini awake, with lpm open");
});
