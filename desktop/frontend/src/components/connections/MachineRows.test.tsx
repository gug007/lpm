// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MACHINE as M } from "../../machineWords";
import type { PeerClient, PeerHostDevice, PeerHostState } from "../../peer/usePeerState";

const mocks = vi.hoisted(() => ({ commands: {} as Record<string, ReturnType<typeof vi.fn>> }));

vi.mock(
  "../../../bridge/commands",
  () =>
    new Proxy(
      {},
      {
        has: () => true,
        get: (_t, prop: string) =>
          prop === "then" ? undefined : (mocks.commands[prop] ??= vi.fn().mockResolvedValue(undefined)),
      },
    ),
);
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));

import { MachinesSection } from "./MachinesSection";

const HOST: PeerHostState = {
  enabled: true,
  port: 8766,
  running: true,
  guestsOnly: false,
  hostId: "here",
  lanHost: "10.0.0.2",
  pairing: null,
  devices: [],
  pairRequests: [],
};
const studio = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "abcd1234",
  alias: "Studio",
  host: "10.0.0.2",
  hostId: "studio",
  port: 8766,
  enabled: true,
  connected: false,
  platform: "macos",
  ...over,
});

let container: HTMLDivElement;
let root: Root;

const command = (name: string) => (mocks.commands[name] ??= vi.fn().mockResolvedValue(undefined));
const show = (macs: PeerClient[], devices: PeerHostDevice[] = []) =>
  act(async () =>
    root.render(<MachinesSection macs={macs} peers={macs} host={{ ...HOST, devices }} refresh={async () => {}} />),
  );
const button = (label: string) =>
  [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  command("ReadClipboardText").mockResolvedValue("");
  command("PeerDiscoveryStart").mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const k of Object.keys(mocks.commands)) delete mocks.commands[k];
});

describe("a computer this one opens", () => {
  it("is paired again from its row, with the cursor where the invite goes", async () => {
    await show([studio({ lastError: "unauthorized" })]);
    expect(container.textContent).toContain("No longer authorized — pair again");
    expect(button("Reconnect")).toBeUndefined();
    await act(async () => button("Pair again…")!.click());
    expect(document.activeElement?.getAttribute("aria-label")).toBe(`Invite from ${M.otherMachine}`);
  });

  it("says it is paused, and is resumed from the closed row", async () => {
    await show([studio({ enabled: false, lastError: "Operation timed out (os error 60)" })]);
    expect(container.textContent).toContain("Paused · its projects don't show here");
    await act(async () => button("Resume")!.click());
    expect(command("PeerSetEnabled")).toHaveBeenCalledWith("abcd1234", true);
  });
});

describe("a computer that opens this one", () => {
  const air: PeerHostDevice = { id: "d1", name: "Air", hostId: "air" };
  const here = `Connected now · can open ${M.thisMachine}'s projects`;

  it("shows whether it is connected right now", async () => {
    await show([], [air]);
    expect(container.textContent).toContain(`Can open ${M.thisMachine}'s projects from over there`);
    await show([], [{ ...air, connected: true }]);
    expect(container.textContent).toContain(here);
    await show([], [{ ...air, connected: false }]);
    expect(container.textContent).not.toContain("Connected now");
  });

  it("still shows it on a row for both ways that this one paused", async () => {
    const both = { id: "d2", name: "Studio", hostId: "studio", connected: true };
    await show([studio({ enabled: false })], [both]);
    expect(container.textContent).toContain("Paused");
    expect(container.textContent).toContain(here);
    await show([studio({ connected: true })], [both]);
    expect(container.textContent).not.toContain("Connected now");
  });
});
