// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  DiskLargest: vi.fn(),
  DiskOthers: vi.fn(async () => [{ id: "projects", name: "Your projects" }]),
  DiskOtherParts: vi.fn(),
  DiskOtherSize: vi.fn(async () => 60e9),
  PeerInvoke: vi.fn(),
  RevealInFinder: vi.fn(async () => null),
}));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const { useAppStore } = await import("../../store/app");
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

const line = (id: string, name: string, parts = true) => ({ id, name, parts });
const part = (id: string, name: string, more = {}) => ({ id, name, bytes: null, project: null, archived: false, ...more });

it("unfolds the projects, biggest first, each opening on a click", async () => {
  const sizes: Record<string, number> = { projects: 60e9, "projects/web": 20e9, "projects/api": 40e9, chats: 3e9 };
  bridge.DiskOthers.mockResolvedValueOnce([line("projects", "Your projects"), line("chats", "Agents' chat history")] as never);
  bridge.DiskOtherSize.mockImplementation((async (id: string) => sizes[id]) as never);
  bridge.DiskOtherParts.mockResolvedValue([
    part("projects/web", "Web", { project: "web" }),
    part("projects/api", "API", { project: "api", archived: true }),
  ]);
  const [selectProject, openArchived] = [vi.fn(), vi.fn(async () => {})];
  useAppStore.setState({ projects: [{ name: "web" }] as never, selectProject, openArchived });
  await open("");
  expect(bridge.DiskOtherSize.mock.calls.flat()).toEqual(["projects", "chats"]);
  expect(bridge.DiskOtherParts).not.toHaveBeenCalled();

  await click(button("Your projects"));
  const rows = [...container.querySelectorAll('[aria-label="Your projects"] li')].map((li) => li.textContent);
  expect(rows).toEqual(["API · Archived40 GB", "Web20 GB"]);
  await click(button("Web"));
  expect(selectProject).toHaveBeenCalledWith("web");
  await click(button("API"));
  expect(openArchived).toHaveBeenCalledWith("api");
  expect(container.textContent).toContain("397 GB");
});

it("says what Docker keeps beside its name, and counts it", async () => {
  bridge.DiskOthers.mockResolvedValueOnce([line("docker", "Docker")] as never);
  bridge.DiskOtherSize.mockResolvedValueOnce(38e9);
  bridge.DiskOtherParts.mockResolvedValue([
    part("docker/images", "images", { bytes: 24.1e9 }),
    part("docker/volumes", "volumes", { bytes: 13.9e9 }),
  ]);
  await open("");
  expect(container.textContent).toContain("Docker images 24.1 GB, volumes 13.9 GB38 GB");
  expect(container.textContent).toContain("422 GB");
  expect(button("Docker")).toBeUndefined();
});
