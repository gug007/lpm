// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => mocks.open(url) }));

import type { PullRequestInfo } from "../types";
import { SidebarRowPr } from "./SidebarRowPr";

const PR: PullRequestInfo = {
  number: 592,
  url: "https://github.com/acme/app/pull/592",
  state: "OPEN",
  title: "Add metrics",
  isDraft: false,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("SidebarRowPr", () => {
  it("opens the pull request without selecting the row", () => {
    const rowClick = vi.fn();
    act(() =>
      root.render(
        <div onClick={rowClick}>
          <SidebarRowPr pr={PR} chip={false} stateWord={false} opens />
        </div>,
      ),
    );
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Open pull request #592 on GitHub");
    act(() => button.click());
    expect(mocks.open).toHaveBeenCalledWith(PR.url);
    expect(rowClick).not.toHaveBeenCalled();
  });

  it("names a GitLab merge request its own way", () => {
    act(() => root.render(<SidebarRowPr pr={{ ...PR, host: "gitlab" }} chip stateWord={false} opens />));
    expect(container.querySelector("button")!.getAttribute("aria-label")).toBe("Open merge request !592 on GitLab");
  });

  it("stays still in the Row builder's copy", () => {
    act(() => root.render(<SidebarRowPr pr={PR} chip stateWord opens={false} />));
    expect(container.querySelector("button")).toBeNull();
    expect(container.textContent).toBe("#592 Open");
  });
});
