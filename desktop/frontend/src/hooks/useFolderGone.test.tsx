// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({ ProjectFolderGone: vi.fn() }));
const store = vi.hoisted(() => ({ refreshProjects: vi.fn(async () => {}) }));
vi.mock("../../bridge/commands", () => commands);
vi.mock("../store/app", () => ({ useAppStore: { getState: () => store } }));

import type { ProjectInfo } from "../types";
import { useFolderGone } from "./useFolderGone";

let container: HTMLDivElement;
let root: Root;
let gone: boolean | undefined;

function Probe({ project, visible }: { project: Partial<ProjectInfo>; visible: boolean }) {
  gone = useFolderGone({ name: "auth", root: "/p/auth", isRemote: false, ...project } as ProjectInfo, visible);
  return null;
}
const show = (project: Partial<ProjectInfo>, visible = true) =>
  act(async () => root.render(<Probe project={project} visible={visible} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  commands.ProjectFolderGone.mockReset().mockResolvedValue(false);
  store.refreshProjects.mockClear();
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("reads the projects again when the folder went while lpm was in the background", async () => {
  await show({});
  expect(store.refreshProjects).not.toHaveBeenCalled();
  commands.ProjectFolderGone.mockResolvedValue(true);
  await act(async () => void window.dispatchEvent(new Event("focus")));
  expect(store.refreshProjects).toHaveBeenCalledTimes(1);
});

it("keeps looking only while the folder is gone", async () => {
  await show({});
  await act(async () => vi.advanceTimersByTimeAsync(60_000));
  expect(commands.ProjectFolderGone).toHaveBeenCalledTimes(1);
  commands.ProjectFolderGone.mockResolvedValue(true);
  await show({ folderGone: "~/auth" });
  expect(gone).toBe(true);
  commands.ProjectFolderGone.mockResolvedValue(false);
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(store.refreshProjects).toHaveBeenCalledTimes(1);
});

it("never asks about a server's folder, or for a page off screen", async () => {
  await show({ isRemote: true });
  await show({}, false);
  expect(commands.ProjectFolderGone).not.toHaveBeenCalled();
});

it("keeps what it knew when a connected computer can't answer", async () => {
  commands.ProjectFolderGone.mockRejectedValue("unknown command");
  await show({ folderGone: "~/auth" });
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(store.refreshProjects).not.toHaveBeenCalled();
});
