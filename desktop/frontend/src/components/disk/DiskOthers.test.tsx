// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  DiskLargest: vi.fn(),
  DiskOthers: vi.fn(async () => [{ id: "projects", name: "Your projects" }]),
  DiskOtherSize: vi.fn(async () => 60e9),
  PeerInvoke: vi.fn(),
  RevealInFinder: vi.fn(async () => null),
}));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const { useDisk } = await import("../../store/disk");
const { useDiskOthers } = await import("../../store/diskOthers");
const { DiskOthers } = await import("./DiskOthers");

let container: HTMLElement;
let root: Root;

const button = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => `${b.textContent}${b.getAttribute("aria-label") ?? ""}`.includes(text));
const click = (el: Element | undefined) => act(async () => void (el as HTMLElement).click());

async function open(machine: string) {
  useDisk.setState({ machine, disk: { free: 40e9, total: 500e9, clones: true } });
  await act(async () => root.render(<DiskOthers key={machine} machine={machine} />));
  await click(button("What takes the rest of the disk"));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useDiskOthers.getState().forget();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("looks for the biggest folders in the rest only when asked, and shows where they are", async () => {
  bridge.DiskLargest.mockResolvedValue([{ path: "/Users/me/Movies", name: "~/Movies", bytes: 39e9 }]);
  await open("");
  expect(container.textContent).toContain("Everything else: the system, apps and your own files");
  expect(container.textContent).toContain("400 GB");
  expect(bridge.DiskLargest).not.toHaveBeenCalled();
  await click(button("See what's in it"));
  expect(container.textContent).toContain("~/Movies39 GB");
  await click(button(": ~/Movies"));
  expect(bridge.RevealInFinder).toHaveBeenCalledWith("/Users/me/Movies");
});

it("asks for an update when the other computer's lpm can't tell", async () => {
  bridge.PeerInvoke.mockImplementation(async (_: string, command: string) => {
    if (command === "disk_others") return [{ id: "projects", name: "Your projects" }];
    if (command === "disk_other_size") return 60e9;
    throw `Command ${command} not found`;
  });
  await open("aaaaaaaa");
  await click(button("See what's in it"));
  expect(container.textContent).toContain("Update lpm on that computer to see what's in it.");
});
