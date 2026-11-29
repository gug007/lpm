// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  browserOpenURL: vi.fn(),
  githubStarred: vi.fn(),
}));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: mocks.browserOpenURL }));
vi.mock("../../../bridge/commands", () => ({ GithubStarred: mocks.githubStarred }));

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
  it("asks for a star while lpm isn't starred", () => {
    render(undefined);
    const button = container.querySelector("button");
    expect(button?.textContent).toBe("Star on GitHub");
    act(() => button?.click());
    expect(mocks.browserOpenURL).toHaveBeenCalledWith(GITHUB_REPO_URL);
  });

  it("is gone once lpm is starred", () => {
    render(true);
    expect(container.querySelector("button")).toBeNull();
  });
});
