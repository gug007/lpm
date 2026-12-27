// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaneMenuButton } from "./PaneMenuButton";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tooltip = () => document.querySelector('[role="tooltip"]');
const menuOpen = () =>
  Array.from(document.querySelectorAll("button")).some((b) => b.textContent?.includes("Open browser"));

describe("PaneMenuButton", () => {
  it("drops its tooltip while its menu is open", () => {
    act(() => {
      root.render(
        <PaneMenuButton
          actions={["review", "toolkit", "browser", "resume"]}
          isDefault
          onRun={vi.fn()}
          onMove={vi.fn()}
          onReset={vi.fn()}
        />,
      );
    });
    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="More options"]')!;

    act(() => {
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    expect(tooltip()?.textContent).toBe("More options");

    act(() => trigger.click());
    expect(menuOpen()).toBe(true);
    expect(tooltip()).toBeNull();

    act(() => {
      trigger.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    expect(tooltip()).toBeNull();
  });

  it("holds the toolbar's own actions, first the ones with no place of their own, while they have no room", () => {
    const onMove = vi.fn();
    act(() => {
      root.render(
        <PaneMenuButton
          actions={["review", "browser"]}
          folded={["files"]}
          lead={() => <button>Split right</button>}
          isDefault
          onRun={vi.fn()}
          onMove={onMove}
          onReset={vi.fn()}
        />,
      );
    });
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="More options"]')!.click());
    const rows = [...document.querySelectorAll("button")].map((b) => b.textContent ?? "");
    const at = (label: string) => rows.findIndex((r) => r.startsWith(label));
    expect([at("Split right"), at("Review changes"), at("Files"), at("Open browser")].every((n, i, all) => n > (all[i - 1] ?? 0))).toBe(true);
    // Files already has a button of its own, back as soon as it fits.
    expect(document.querySelectorAll('[aria-label="Show as a button"]')).toHaveLength(2);

    const files = [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Files"))!;
    act(() => void files.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Show in the menu instead")!.click());
    expect(onMove).toHaveBeenCalledWith("files", false);
  });
});
