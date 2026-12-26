// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  BrowseFolder: vi.fn(),
  DiskAddFolder: vi.fn(),
  DiskLook: vi.fn(),
  PeerInvoke: vi.fn(),
  PeerState: vi.fn(async () => ({ peers: [{ slug: "aaaaaaaa", alias: "Studio", connected: true }] })),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast }));

const { useDisk } = await import("../../store/disk");
const { DiskAddFolder } = await import("./DiskAddFolder");

const place = { id: "folder/1", name: "~/scratch" };
let container: HTMLElement;
let root: Root;

const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const click = (el: Element | undefined) => act(async () => void (el as HTMLElement).click());

async function render(machine: string) {
  useDisk.setState({ machine, items: [], left: [] });
  await act(async () => root.render(<DiskAddFolder machine={machine} />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("adds the folder that was picked, and nothing when none was", async () => {
  await render("");
  bridge.BrowseFolder.mockResolvedValueOnce("");
  await click(button("Add a folder…"));
  expect(bridge.DiskAddFolder).not.toHaveBeenCalled();

  bridge.BrowseFolder.mockResolvedValueOnce("/Users/me/scratch");
  bridge.DiskAddFolder.mockResolvedValue(place);
  const item = { id: place.id, group: "folders", name: place.name, project: null, bytes: 5, usedAt: null, tick: false };
  bridge.DiskLook.mockResolvedValue({ items: [item], leftAlone: null });
  await click(button("Add a folder…"));
  expect(bridge.DiskAddFolder).toHaveBeenCalledWith("/Users/me/scratch");
  expect(useDisk.getState().items.map((i) => i.id)).toEqual(["folder/1"]);
});

it("says why a folder can't be added", async () => {
  await render("");
  bridge.BrowseFolder.mockResolvedValue("/Users/me/work");
  bridge.DiskAddFolder.mockRejectedValue("It has uncommitted Git changes.");
  await click(button("Add a folder…"));
  expect(toast.error).toHaveBeenCalledWith("Couldn't add that folder", { description: "It has uncommitted Git changes." });
});

it("picks from the connected computer's own folders, and asks for a newer lpm there", async () => {
  bridge.PeerInvoke.mockImplementation(async (_: string, command: string) => {
    if (command === "list_dirs") return { path: "/home/me", parent: "/home", dirs: ["scratch"] };
    throw `Command ${command} not found`;
  });
  await render("aaaaaaaa");
  await click(button("Add a folder…"));
  expect(bridge.BrowseFolder).not.toHaveBeenCalled();
  await click(button("Add folder"));
  expect(bridge.PeerInvoke).toHaveBeenCalledWith("aaaaaaaa", "disk_add_folder", { path: "/home/me" });
  expect(toast.error).toHaveBeenCalledWith("Couldn't add that folder", { description: "Update lpm on Studio first." });
});
