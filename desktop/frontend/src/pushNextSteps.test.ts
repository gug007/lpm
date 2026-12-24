// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CommitChecksInfo, PrCheck, PullRequestInfo } from "./types";

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  open: vi.fn(),
  fetchCi: vi.fn(),
  host: vi.fn(),
  success: vi.fn(() => "t1"),
  live: vi.fn(() => ({})),
}));

vi.mock("../bridge/commands", () => ({ GitStatus: mocks.status, GitDefaultBranch: async () => "main" }));
vi.mock("../bridge/runtime", () => ({ BrowserOpenURL: mocks.open }));
vi.mock("./branchCi", () => ({ fetchBranchCi: mocks.fetchCi }));
vi.mock("./gitForge", async (original) => ({ ...(await original<object>()), loadGitHost: mocks.host }));
vi.mock("./notifications/toast", () => ({ toast: { success: mocks.success } }));
vi.mock("./notifications/liveToasts", () => ({ findLiveToast: mocks.live }));
vi.mock("./store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "web", root: "/web" }], detached: new Set(), selected: "web" }) },
}));

import { announcePush, nextSteps, runsUrl } from "./pushNextSteps";
import { useBranchPr } from "./store/branchPr";
import { useGitRequest } from "./store/gitRequest";
import { forgeWords } from "./gitForge";

const check: PrCheck = { name: "test", workflow: "CI", state: "pending", url: "" };
const pr = (over: Partial<PullRequestInfo> = {}) =>
  ({ number: 7, url: "https://github.com/o/r/pull/7", state: "OPEN", title: "t", checks: [check], ...over }) as PullRequestInfo;
const commit: CommitChecksInfo = { sha: "a", title: "t", url: "https://github.com/o/r/commit/a", checks: [check] };
const labels = (steps: { label: string }[]) => steps.map((s) => s.label);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.status.mockResolvedValue({ branch: "feature", detached: false });
  mocks.fetchCi.mockResolvedValue({ pr: null, commit: null });
  mocks.host.mockResolvedValue({ kind: "github", cliFound: true });
  useBranchPr.setState({ entries: {} });
});

describe("nextSteps", () => {
  it("opens an open pull request and watches its checks", () => {
    const steps = nextSteps("/web", { pr: pr(), commit: null }, null);
    expect(labels(steps)).toEqual(["Open PR", "Watch checks"]);
    steps[0].onClick();
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/o/r/pull/7");
  });

  it("offers a pull request when the branch has none", () => {
    const steps = nextSteps("/web", { pr: null, commit }, forgeWords("github"));
    expect(labels(steps)).toEqual(["Create PR", "Watch checks"]);
    steps[0].onClick();
    expect(useGitRequest.getState().take()).toEqual({ name: "web", path: "/web", kind: "pr" });
  });

  it("offers nothing on a default branch without checks", () => {
    expect(nextSteps("/web", { pr: pr({ state: "MERGED" }), commit: null }, null)).toEqual([]);
  });
});

describe("announcePush", () => {
  it("says it landed at once, then adds the buttons to the same toast", async () => {
    mocks.fetchCi.mockResolvedValue({ pr: pr(), commit: null });
    const done = announcePush("Pushed feature", "/web");
    expect(mocks.success).toHaveBeenCalledWith("Pushed feature", {});
    await done;
    const [title, options] = mocks.success.mock.lastCall as unknown as [string, { id: string; actions: { label: string }[] }];
    expect(title).toBe("Pushed feature");
    expect(options.id).toBe("t1");
    expect(labels(options.actions)).toEqual(["Open PR", "Watch checks"]);
  });

  it("doesn't look the pull request up again when the footer knows it", async () => {
    useBranchPr.getState().setEntry("/web", { branch: "feature", pr: pr(), commit: null, checkedAt: 0 });
    await announcePush("Pushed feature", "/web");
    expect(mocks.fetchCi).not.toHaveBeenCalled();
    expect(mocks.success).toHaveBeenCalledTimes(2);
  });

  it("leaves a toast that was closed alone", async () => {
    mocks.live.mockReturnValueOnce(undefined as never);
    await announcePush("Pushed feature", "/web");
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });
});

it("finds a repository's runs from a commit's page", () => {
  expect(runsUrl("https://github.com/o/r/commit/abc")).toBe("https://github.com/o/r/actions");
  expect(runsUrl("https://gitlab.com/t/a/-/commit/abc")).toBe("https://gitlab.com/t/a/-/pipelines");
});
