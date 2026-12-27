// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  log: vi.fn(),
  host: vi.fn(),
  create: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  GitDefaultBranch: vi.fn(async () => "main"),
  GitLogBranch: mocks.log,
  GitHostInfo: mocks.host,
}));

import type { main } from "../../bridge/models";
import { rememberCreatedPr, useBranchPr } from "../store/branchPr";
import { BranchCreatePr } from "./BranchCreatePr";

let container: HTMLDivElement;
let root: Root;
const button = () => container.querySelector("button");
const status = (patch: Partial<main.GitStatus> = {}) =>
  ({ isGitRepo: true, branch: "docs/api", detached: false, hasUpstream: true, ahead: 0, behind: 0, ...patch }) as main.GitStatus;

async function show(patch?: Partial<main.GitStatus>, looked = true) {
  const branch = patch?.branch ?? "docs/api";
  if (looked) useBranchPr.setState({ entries: { "/p": { branch, pr: null, checkedAt: 1 } } });
  await act(async () =>
    root.render(<BranchCreatePr projectPath="/p" status={status(patch)} active onCreate={mocks.create} />),
  );
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useBranchPr.setState({ entries: {} });
  mocks.log.mockReset().mockResolvedValue([{ hash: "a" }]);
  mocks.host.mockReset().mockResolvedValue({ kind: "github", host: "github.com", cliFound: true });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("asks for the Create PR dialog on a pushed branch, and goes once there is one", async () => {
  await show();
  expect(button()!.textContent).toBe("Create PR");
  act(() => button()!.click());
  expect(mocks.create).toHaveBeenCalledOnce();
  act(() => rememberCreatedPr("/p", "docs/api", "https://github.com/o/r/pull/7", "Docs"));
  expect(button()).toBeNull();
});

it.each([
  ["the main branch", { branch: "main" }],
  ["commits still to push", { ahead: 1 }],
  ["a branch that isn't pushed", { hasUpstream: false }],
  ["a detached commit", { detached: true }],
  ["a merge under way", { halfway: "merge" }],
])("isn't there on %s", async (_, patch) => {
  await show(patch as Partial<main.GitStatus>);
  expect(button()).toBeNull();
});

it("isn't there with nothing of its own, before anyone looked, or without the host's CLI", async () => {
  mocks.log.mockResolvedValue([]);
  await show();
  expect(button()).toBeNull();
  mocks.log.mockResolvedValue([{ hash: "a" }]);
  await show({ branch: "docs/b" }, false);
  expect(button()).toBeNull();
  mocks.host.mockResolvedValue({ kind: "github", host: "github.com", cliFound: false });
  await show({ branch: "docs/c" });
  expect(button()).toBeNull();
});

it("says merge request on GitLab", async () => {
  mocks.host.mockResolvedValue({ kind: "gitlab", host: "gitlab.com", cliFound: true });
  await show();
  expect(button()!.textContent).toBe("Create MR");
});
