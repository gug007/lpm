// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ agentLimits: vi.fn(), changed: null as null | ((m: unknown) => void) }));
vi.mock("../../bridge/commands", () => ({ AgentLimits: mocks.agentLimits, PeerInvoke: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (m: unknown) => void) => {
    if (name === "agent-limits-changed") mocks.changed = cb;
    return () => {};
  },
}));

import { useAgentLimits } from "./useAgentLimits";
import { useMenuAccountUsage, type MenuAccountUsage } from "./useMenuAccountUsage";

const reading = (usedPercent: number) => ({
  "claude:work": {
    provider: "claude",
    accountId: "work",
    weekly: { usedPercent, resetsAt: Math.floor(Date.now() / 1000) + 86_400 },
    updatedAt: Date.now(),
  },
});

let root: Root;
let menu: MenuAccountUsage;
const Meter = () => (useAgentLimits(), null);
const Menu = () => ((menu = useMenuAccountUsage(null, "claude")), null);
const render = (meter: boolean, open: boolean) =>
  act(async () =>
    root.render(
      <>
        {meter && <Meter key="meter" />}
        {open && <Menu key="menu" />}
      </>,
    ),
  );

beforeEach(() => {
  mocks.agentLimits.mockResolvedValue(reading(50));
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("opens complete on readings the sidebar follows, and holds them while open", async () => {
  await render(true, false);
  await render(true, true);
  expect(menu.reserve).toBe(false);
  expect(menu.usageOf("work")?.percentText).toBe("50%");
  await act(async () => mocks.changed?.(reading(95)));
  expect(menu.usageOf("work")?.limit).toBeNull();
  await render(true, false);
  await render(true, true);
  expect(menu.usageOf("work")?.limit?.tone).toBe("amber");
});

it("keeps room for readings that aren't here yet", async () => {
  let arrive = (_: unknown) => {};
  mocks.agentLimits.mockReturnValue(new Promise((done) => (arrive = done)));
  await render(false, true);
  expect(menu.reserve).toBe(true);
  expect(menu.usageOf("work")).toBeNull();
  await act(async () => arrive(reading(95)));
  expect(menu.reserve).toBe(true);
  expect(menu.usageOf("work")?.percentText).toBe("95%");
});
