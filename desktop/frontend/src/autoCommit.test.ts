// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "./notifications/types";

const mocks = vi.hoisted(() => ({
  commit: vi.fn(),
  push: vi.fn(),
  plainPush: vi.fn(),
  announce: vi.fn(),
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

vi.mock("../bridge/commands", () => {
  const commands: Record<string, unknown> = {
    GitCommitChecked: mocks.commit,
    GitPushRebasing: mocks.push,
    GitPush: mocks.plainPush,
  };
  return new Proxy(commands, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null)))),
  });
});
vi.mock("../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("./pushNextSteps", () => ({ announcePush: mocks.announce }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));

import { runAutoCommit } from "./autoCommit";

const run = (generate = vi.fn(async () => "feat: plans\n\nMore")) => {
  const done = runAutoCommit({ projectName: "shop", projectPath: "/shop", paths: ["a.ts"], andPush: true, generate });
  return { done, generate };
};
const failed = () => mocks.toast.error.mock.calls.at(-1)! as [string, ToastOptions];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.toast.loading.mockImplementation((_title: string, options?: ToastOptions) => options?.id ?? "t1");
  mocks.commit.mockResolvedValue(null);
  mocks.push.mockResolvedValue(false);
});

describe("Auto Commit and Push", () => {
  it("says the commit is made when only the push fails, and Retry pushes alone", async () => {
    mocks.push.mockRejectedValueOnce("fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com");
    const { done, generate } = run();
    await done;
    expect(failed()).toEqual([
      "shop: committed, but not pushed",
      expect.objectContaining({ id: "t1", description: "Could not resolve host: github.com" }),
    ]);

    failed()[1].retry!();
    await vi.waitFor(() => expect(mocks.announce).toHaveBeenCalled());
    expect(mocks.announce.mock.calls[0]).toEqual([
      "shop: committed and pushed",
      "/shop",
      { id: "t1", description: "feat: plans" },
    ]);
    expect(mocks.push).toHaveBeenCalledTimes(2);
    expect(mocks.commit).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(mocks.plainPush).not.toHaveBeenCalled();
  });

  it("says when it had to take in new remote commits first", async () => {
    mocks.push.mockResolvedValueOnce(true);
    await run().done;
    expect(mocks.announce.mock.calls[0][0]).toBe("shop: committed, rebased onto new remote commits, and pushed");
  });

  it("offers no push when the commit itself fails", async () => {
    mocks.commit.mockRejectedValueOnce("nothing to commit");
    await run().done;
    expect(mocks.push).not.toHaveBeenCalled();
    expect(failed()[0]).toBe("Couldn't commit and push shop: nothing to commit");
  });
});
