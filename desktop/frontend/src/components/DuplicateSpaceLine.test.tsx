// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { prefixName } from "../peer/markers";

const h = vi.hoisted(() => ({ DuplicateSpace: vi.fn(), scan: vi.fn() }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  DuplicateSpace: h.DuplicateSpace,
}));
vi.mock("../store/disk", () => ({ useDisk: { getState: () => ({ machine: "", scan: h.scan }) } }));
vi.mock("./disk/DiskSpaceModal", () => ({
  DiskSpaceModal: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? <button onClick={onClose}>Close the page</button> : null,
}));

const { DuplicateSpaceLine } = await import("./DuplicateSpaceLine");
const GB = 1024 ** 3;
const space = (free: number) => ({ free: free * GB, total: 500 * GB, clones: false, bytes: 2 * GB });
let container: HTMLElement;
let root: Root;

const render = (project: string) =>
  act(async () =>
    root.render(<DuplicateSpaceLine project={project} worktree={false} count={2} noun="copies" where="this Mac" />),
  );
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);
const click = (text: string) => act(async () => void button(text)!.click());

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

it("offers to free up space only when the copies would leave little", async () => {
  h.DuplicateSpace.mockResolvedValue(space(300));
  await render("web");
  expect(container.textContent).toContain("300 GB free on this Mac");
  expect(button("Free up space")).toBeUndefined();
});

it("reads the free space again once the page closes", async () => {
  h.DuplicateSpace.mockResolvedValue(space(30));
  await render("web");
  await click("Free up space");
  expect(h.scan).not.toHaveBeenCalled();
  h.DuplicateSpace.mockResolvedValue(space(90));
  await click("Close the page");
  expect(container.textContent).toContain("90 GB free on this Mac");
  expect(button("Free up space")).toBeUndefined();
});

it("opens the page for the computer the copies go to", async () => {
  h.DuplicateSpace.mockResolvedValue(space(30));
  await render(prefixName("aaaaaaaa", "web"));
  await click("Free up space");
  expect(h.scan).toHaveBeenCalledWith("aaaaaaaa");
});
