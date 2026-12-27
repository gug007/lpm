// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { useGitStatus } from "../hooks/useGitStatus";

const commands = vi.hoisted(() => ({ PullBranch: vi.fn(), GitPush: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), loading: vi.fn() }));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null)))),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../hooks/useBranchSearch", () => ({ useBranchSearch: () => null }));
vi.mock("../hooks/useRecentCommits", () => ({ useRecentCommits: () => [] }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));

import { BranchSwitcher } from "./BranchSwitcher";

const BLOCKED = "Your changes to a.ts would be overwritten. Commit them first, or pull with autostash.";

const refresh = vi.fn();
const gitState = {
  status: { isGitRepo: true, branch: "main", uncommitted: 1, ahead: 1, behind: 2, hasUpstream: true, hasRemote: true },
  branches: [],
  diffStat: null,
  refresh,
} as unknown as ReturnType<typeof useGitStatus>;

let container: HTMLDivElement;
let root: Root;

const sync = async () => {
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent === "Sync")!;
  await act(async () => button.click());
};

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  commands.PullBranch.mockResolvedValue(null);
  commands.GitPush.mockResolvedValue(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(<BranchSwitcher projectName="web" projectPath="/web" gitState={gitState} active onCreatePr={() => {}} />),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("offers autostash when local changes stop the pull, then syncs with it", async () => {
  commands.PullBranch.mockRejectedValueOnce(BLOCKED);
  await sync();
  expect(commands.GitPush).not.toHaveBeenCalled();
  const [message, options] = toast.error.mock.calls[0];
  expect(message).toBe(`Couldn't sync: ${BLOCKED}`);
  expect(options.retry).toBeUndefined();
  expect(options.action.label).toBe("Pull with autostash");

  await act(async () => options.action.onClick());
  expect(commands.PullBranch.mock.lastCall![2]).toContain("--autostash");
  expect(commands.GitPush).toHaveBeenCalledOnce();
});

it("shows the conflicts a pull left as they are, and reads the files again", async () => {
  commands.PullBranch.mockRejectedValueOnce("Pulled, but a.ts has conflicts.");
  await sync();
  expect(toast.error.mock.calls[0][0]).toBe("Pulled, but a.ts has conflicts.");
  expect(refresh).toHaveBeenCalled();
});

it("says the pull went through when only the push failed", async () => {
  commands.GitPush.mockRejectedValueOnce("Permission denied");
  await sync();
  expect(toast.error.mock.calls[0][0]).toBe("Pulled, but couldn't push: Permission denied");
});
