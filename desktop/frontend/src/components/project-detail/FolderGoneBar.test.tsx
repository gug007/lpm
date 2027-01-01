// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({ BrowseFolder: vi.fn(), LocateImportedProject: vi.fn() }));
const store = vi.hoisted(() => ({ refreshProjects: vi.fn(async () => {}) }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../../../bridge/commands", () => commands);
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => store } }));
vi.mock("../../notifications/toast", () => ({ toast }));
vi.mock("../RemoteFolderBrowserModal", () => ({
  RemoteFolderBrowserModal: ({ open, onChoose }: { open: boolean; onChoose: (p: string) => void }) =>
    open ? <button onClick={() => onChoose("/srv/auth")}>host folder</button> : null,
}));
vi.mock("../RemoveProjectDialog", () => ({ RemoveProjectDialog: () => <p>remove dialog</p> }));

import type { ProjectInfo } from "../../types";
import { FolderGoneBar } from "./FolderGoneBar";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  commands.BrowseFolder.mockReset();
  commands.LocateImportedProject.mockReset().mockResolvedValue([]);
  store.refreshProjects.mockClear();
  toast.error.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const project = { name: "auth", root: "/Users/me/Projects/auth-service", folderGone: "~/Projects/auth-service" } as ProjectInfo;
const show = (host?: { slug: string; alias: string }) =>
  act(() => root.render(<FolderGoneBar project={project} label="auth-service" host={host} />));
const click = (text: string) =>
  act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === text)!.click());

it("names the folder and points the project at the one chosen", async () => {
  show();
  expect(container.textContent).toContain(
    "lpm can't find ~/Projects/auth-service. It may have been moved or deleted.",
  );
  commands.BrowseFolder.mockResolvedValue("/Users/me/Code/auth");
  await click("Choose folder…");
  expect(commands.LocateImportedProject).toHaveBeenCalledWith("auth", "/Users/me/Code/auth");
  expect(store.refreshProjects).toHaveBeenCalled();
});

it("changes nothing when the picker is closed, and says when the folder can't be set", async () => {
  show();
  commands.BrowseFolder.mockResolvedValue("");
  await click("Choose folder…");
  expect(commands.LocateImportedProject).not.toHaveBeenCalled();
  commands.BrowseFolder.mockResolvedValue("/x");
  commands.LocateImportedProject.mockRejectedValue("no access");
  await click("Choose folder…");
  expect(toast.error).toHaveBeenCalledWith("Couldn't set the folder of auth-service: no access");
});

it("browses the connected computer's own folders", async () => {
  show({ slug: "aaaabbbb", alias: "Studio" });
  await click("Choose folder…");
  expect(commands.BrowseFolder).not.toHaveBeenCalled();
  await click("host folder");
  expect(commands.LocateImportedProject).toHaveBeenCalledWith("auth", "/srv/auth");
});

it("asks before removing", async () => {
  show();
  await click("Remove from lpm");
  expect(container.textContent).toContain("remove dialog");
});
