// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { groupRows, type DiskItem } from "../../diskItems";

const bridge = vi.hoisted(() => ({
  DiskPick: vi.fn(async () => undefined),
  DiskResetPicks: vi.fn(async () => undefined),
}));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const { NO_PICKS } = await import("../../diskPicks");
const { useDisk } = await import("../../store/disk");
const { DiskHero } = await import("./DiskHero");

const web: DiskItem = { id: "build/web", group: "build", name: "web", project: "web", bytes: 3e9, usedAt: null, tick: true };
let container: HTMLElement;
let root: Root;

function Page() {
  const { items, picks } = useDisk();
  return <DiskHero groups={groupRows(items, picks)} onClean={() => {}} />;
}
const reset = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset to default");

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useDisk.setState({ machine: "", items: [web], checkedAt: Date.now(), picks: NO_PICKS, memory: "kept", run: null, error: null, outlook: null, earlier: {} });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Page />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("offers lpm's own choice again only once something differs from it", async () => {
  expect(container.textContent).toContain("Free up 3 GB");
  expect(reset()).toBeUndefined();
  await act(async () => useDisk.getState().pick("build", false, [web]));
  expect(container.textContent).toContain("Nothing selected");
  expect(bridge.DiskPick).toHaveBeenCalledWith("build", ["build/web"], false);
  await act(async () => reset()!.click());
  expect(bridge.DiskResetPicks).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain("Free up 3 GB");
  expect(reset()).toBeUndefined();
});

it("says when the disk is full and what grew, but not while it cleans", async () => {
  const at = Date.now() / 1000 - 86_400;
  const outlook = { fullInDays: 9, less: { bytes: 20e9, since: at } };
  await act(async () => useDisk.setState({ outlook, earlier: { "build/web": { at, bytes: 1e9 } } }));
  expect(container.textContent).toContain("20 GB less is free than yesterday. At this pace the disk is full in about 9 days.");
  expect(container.textContent).toContain("Grew most since yesterday: web (2 GB).");
  const run = { plan: [web], results: {}, stopping: false, over: false, freeBefore: null };
  await act(async () => useDisk.setState({ run }));
  expect(container.textContent).not.toContain("At this pace");
});

it("says so when the ticks can't be read, and starts over", async () => {
  act(() => useDisk.setState({ memory: "unread" }));
  expect(container.textContent).toContain("can't be read any more");
  await act(async () => reset()!.click());
  expect(container.textContent).not.toContain("can't be read any more");
  expect(reset()).toBeUndefined();
});
