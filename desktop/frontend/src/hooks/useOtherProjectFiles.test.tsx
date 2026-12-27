// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const listDir = vi.fn();
vi.mock("../../bridge/commands", () => ({ ListDirFiles: (...args: unknown[]) => listDir(...args) }));

import type { ProjectInfo } from "../types";
import { otherProjects, useOtherProjectFiles } from "./useOtherProjectFiles";

const project = (name: string, root: string, more: Partial<ProjectInfo> = {}) => ({ name, root, ...more }) as ProjectInfo;
const own = project("site", "/p/site");
const projects = [
  own,
  project("auth", "/p/auth", { label: "Auth Service" }),
  project("box", "/srv/box", { isRemote: true }),
  project("peer-0a1b2c3d-api", "/@peer-0a1b2c3d/srv/api"),
];

let root: Root;
let files: ReturnType<typeof useOtherProjectFiles>;

function Composer() {
  files = useOtherProjectFiles(projects, own, true);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Composer />));
  listDir.mockReset().mockResolvedValue([{ path: "internal/session.go", isDir: false }]);
});

afterEach(() => act(() => root.unmount()));

it("offers only the projects on the same computer", () => {
  expect(otherProjects(projects, own).map((p) => p.root)).toEqual(["/p/auth"]);
  expect(otherProjects(projects, projects[2])).toEqual([]);
});

it("reads the files when the slash is typed, not before", async () => {
  act(() => files.readFor("auth-servic"));
  act(() => files.readFor("auth-service"));
  expect(listDir).not.toHaveBeenCalled();
  await act(async () => files.readFor("auth-service/"));
  await act(async () => files.readFor("auth-service/s"));
  expect(listDir).toHaveBeenCalledTimes(1);
  expect(listDir).toHaveBeenCalledWith("/p/auth");
  expect(files.find("auth-service/s")).toMatchObject({
    rest: "s",
    items: [{ kind: "file", insert: "/p/auth/internal/session.go", from: "Auth Service" }],
  });
  expect(files.find("auth/")?.items).toHaveLength(1);
});
