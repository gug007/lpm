// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ projects: [] as unknown[], peers: [] as unknown[], add: vi.fn() }));
vi.mock("../../store/app", () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ projects: mocks.projects, addProjectForPeer: mocks.add }),
}));
vi.mock("../../peer/usePeerState", () => ({ usePeerState: () => ({ state: { peers: mocks.peers }, loaded: true }) }));
vi.mock("../ui/ContextMenuSubmenu", () => ({
  ContextMenuSubmenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { TabContinueOnSubmenu } from "./TabContinueOnSubmenu";

const docs = { name: "docs-site", root: "/code/docs-site", isRemote: false };
const twin = { name: "peer-abcd1234-docs-site", root: "/@peer-abcd1234/code/docs-site", isRemote: false };
const studio = { slug: "abcd1234", alias: "Mac Studio", enabled: true, connected: true, supportsHandoff: true };
const air = { ...studio, slug: "beefbeef", alias: "MacBook Air", connected: false };
const onPick = vi.fn();
const onClose = vi.fn();
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.peers = [studio, air];
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const render = (projects: unknown[]) => {
  mocks.projects = projects;
  act(() => root.render(<TabContinueOnSubmenu projectName="docs-site" onPick={onPick} onClose={onClose} />));
};
const row = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name))!;

it("offers to add the project where only that is missing", () => {
  render([docs]);
  expect(row("Mac Studio").textContent).toContain("docs-site isn't there. Add it…");
  act(() => row("Mac Studio").click());
  expect(mocks.add).toHaveBeenCalledWith("abcd1234", "Mac Studio", true);
  expect(onPick).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledOnce();
  expect(row("MacBook Air").disabled).toBe(true);
});

it("moves the agent once the project is there", () => {
  render([docs, twin]);
  act(() => row("Mac Studio").click());
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ project: twin.name }));
  expect(mocks.add).not.toHaveBeenCalled();
});
