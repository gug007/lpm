// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({ status: vi.fn() }));
const app = vi.hoisted(() => ({ projects: [{ name: "ml", label: "ML pipeline" }] }));
vi.mock("../store/app", () => ({ useAppStore: (select: (state: unknown) => unknown) => select(app) }));
vi.mock("../../bridge/commands", () => ({ GitStatus: git.status }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { CommitPlace } from "./CommitPlace";

let container: HTMLDivElement;
let root: Root;

const show = async (status: object) => {
  git.status.mockResolvedValue({ isGitRepo: true, detached: false, ...status });
  await act(async () => root.render(<CommitPlace projectName="ml" projectPath="/p/ml" />));
  return container.textContent;
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("names the project by its label, and the branch", async () => {
  expect(await show({ branch: "exp/data-pipeline-v3" })).toBe("ML pipeline·exp/data-pipeline-v3");
});

it("names a detached HEAD", async () => {
  expect(await show({ branch: "a1b2c3d", detached: true })).toBe("ML pipeline·Detached HEAD");
});
