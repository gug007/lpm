// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  browserOpenURL: vi.fn(),
  githubStarred: vi.fn(),
  githubSetStar: vi.fn(),
}));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: mocks.browserOpenURL }));
vi.mock("../../../bridge/commands", () => ({
  GithubStarred: mocks.githubStarred,
  GithubSetStar: mocks.githubSetStar,
}));

import { GITHUB_REPO_URL } from "../../githubIssue";
import { useSettingsStore } from "../../store/settings";
import { RecapStarLink } from "./RecapStarLink";

let container: HTMLDivElement;
let root: Root;

function render(githubStarred: boolean | undefined) {
  useSettingsStore.setState({ githubStarred });
  act(() => root.render(<RecapStarLink />));
}

beforeEach(() => {
  mocks.githubSetStar.mockRejectedValue(new Error("gh isn't installed"));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useSettingsStore.setState({ githubStarred: undefined });
  vi.clearAllMocks();
});

describe("RecapStarLink", () => {
  it("asks for a star while lpm isn't starred, in the browser when gh can't give it", async () => {
    render(undefined);
    const button = container.querySelector("button");
    expect(button?.textContent).toBe("Star on GitHub");
    await act(async () => button?.click());
    expect(mocks.githubSetStar).toHaveBeenCalledWith(true);
    expect(mocks.browserOpenURL).toHaveBeenCalledWith(GITHUB_REPO_URL);
  });

  it("is gone once lpm is starred", () => {
    render(true);
    expect(container.querySelector("button")).toBeNull();
  });
});
