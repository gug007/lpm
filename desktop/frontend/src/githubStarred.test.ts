// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  browserOpenURL: vi.fn(),
  githubStarred: vi.fn(),
  githubSetStar: vi.fn(),
}));

vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../bridge/runtime", () => ({ BrowserOpenURL: mocks.browserOpenURL }));
vi.mock("../bridge/commands", () => ({
  GithubStarred: mocks.githubStarred,
  GithubSetStar: mocks.githubSetStar,
}));

import { GITHUB_REPO_URL } from "./githubIssue";
import { starOnGithub } from "./githubStarred";
import { useSettingsStore, type Settings } from "./store/settings";

const update = vi.fn(async (partial: Partial<Settings>) => {
  useSettingsStore.setState(partial);
});

function successOptions() {
  const [message, options] = mocks.toast.success.mock.calls[0];
  return { message, options };
}

beforeEach(() => {
  useSettingsStore.setState({ githubStarred: undefined, update } as never);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("starOnGithub", () => {
  it("stars lpm through gh in one click and names the account", async () => {
    mocks.githubSetStar.mockResolvedValue("octocat");
    await starOnGithub();

    expect(mocks.githubSetStar).toHaveBeenCalledWith(true);
    expect(mocks.browserOpenURL).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().githubStarred).toBe(true);
    const { message, options } = successOptions();
    expect(message).toBe("Starred lpm as @octocat");
    expect(options.action.label).toBe("Undo");
  });

  it("opens the repo in the browser when gh can't give the star", async () => {
    mocks.githubSetStar.mockRejectedValue(new Error("no GitHub account signed in to gh"));
    await starOnGithub();

    expect(mocks.browserOpenURL).toHaveBeenCalledWith(GITHUB_REPO_URL);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("treats an empty login like no gh", async () => {
    mocks.githubSetStar.mockResolvedValue("");
    await starOnGithub();

    expect(mocks.browserOpenURL).toHaveBeenCalledWith(GITHUB_REPO_URL);
    expect(useSettingsStore.getState().githubStarred).toBeUndefined();
  });

  it("takes the star back from Undo", async () => {
    mocks.githubSetStar.mockResolvedValue("octocat");
    await starOnGithub();
    successOptions().options.action.onClick();
    await vi.waitFor(() => expect(useSettingsStore.getState().githubStarred).toBe(false));

    expect(mocks.githubSetStar).toHaveBeenLastCalledWith(false);
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("says so, and points to GitHub, when Undo can't take the star back", async () => {
    mocks.githubSetStar.mockResolvedValueOnce("octocat").mockRejectedValueOnce(new Error("offline"));
    await starOnGithub();
    successOptions().options.action.onClick();
    await vi.waitFor(() => expect(mocks.toast.error).toHaveBeenCalledTimes(1));

    expect(useSettingsStore.getState().githubStarred).toBe(true);
    const [, options] = mocks.toast.error.mock.calls[0];
    options.action.onClick();
    expect(mocks.browserOpenURL).toHaveBeenCalledWith(GITHUB_REPO_URL);
  });
});
