// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  CreatePullRequest: vi.fn(),
  GenerateCommitMessage: vi.fn(),
  GeneratePRTitle: vi.fn(),
  GitChangedFiles: vi.fn(),
  GitCommit: vi.fn(),
  GitDefaultBranch: vi.fn(),
  GitPush: vi.fn(),
  GitStatus: vi.fn(),
}));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve("")))),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("./PRCreatedView", () => ({ PRCreatedView: ({ url }: { url: string }) => <p>Opened {url}</p> }));

import { AutoPRModal } from "./AutoPRModal";

const AI = { cli: "claude" as const, model: "", effort: "", fast: false };
const status = (over = {}) => ({ branch: "feat/plans", uncommitted: 2, hasUpstream: true, ahead: 0, ...over });

let root: Root;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  commands.GitStatus.mockResolvedValue(status());
  commands.GitDefaultBranch.mockResolvedValue("main");
  commands.GitChangedFiles.mockResolvedValue([{ path: "a.ts" }]);
  commands.GenerateCommitMessage.mockResolvedValue("feat: plans");
  commands.GeneratePRTitle.mockResolvedValue("Plans");
  commands.GitCommit.mockResolvedValue(undefined);
  commands.GitPush.mockResolvedValue(undefined);
  commands.CreatePullRequest.mockResolvedValue("https://github.com/a/b/pull/9");
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

const open = async () => {
  await act(async () =>
    root.render(<AutoPRModal open projectName="shop" projectPath="/shop" ai={AI} onClose={vi.fn()} onChanged={vi.fn()} />),
  );
  await settle();
};

describe("a push that fails after the commit", () => {
  it("says the commit is made, and Retry goes on from the push", async () => {
    commands.GitPush.mockRejectedValueOnce("ssh: Could not resolve hostname github.com: nope\nfatal: Could not read");
    await open();
    expect(document.body.textContent).toContain("Committed, but not pushed");
    expect(document.body.textContent).toContain("Could not resolve hostname github.com");
    expect(button("Run again")).toBeUndefined();

    // An agent changed something since: that isn't Retry's to commit.
    commands.GitStatus.mockResolvedValue(status({ uncommitted: 1, ahead: 1 }));
    await act(async () => button("Retry")!.click());
    await settle();
    expect(commands.GitCommit).toHaveBeenCalledTimes(1);
    expect(commands.GitPush).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain("Opened https://github.com/a/b/pull/9");
  });

  it("runs from the start again when the commit is what failed", async () => {
    commands.GitCommit.mockRejectedValueOnce("nothing to commit");
    await open();
    expect(document.body.textContent).not.toContain("Committed, but not pushed");
    await act(async () => button("Run again")!.click());
    await settle();
    expect(commands.GitCommit).toHaveBeenCalledTimes(2);
  });
});
