// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabContextMenu } from "./TabContextMenu";

let host: HTMLDivElement;
let root: Root;
const onCloseTab = vi.fn();
const onCloseAround = vi.fn();
const nothing = () => {};

const close = () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Close") && !b.textContent.includes("tabs"))!;

async function render(pinned: boolean, others = 0, toTheRight = 0) {
  await act(async () => {
    root.render(
      <TabContextMenu
        x={0}
        y={0}
        pinned={pinned}
        canFork={false}
        canForkCopy={false}
        others={others}
        toTheRight={toTheRight}
        canRestoreSessionTitle={false}
        canShare={false}
        onShare={nothing}
        onRename={nothing}
        onRestoreSessionTitle={nothing}
        onTogglePin={nothing}
        onFork={nothing}
        onForkCopy={nothing}
        onCloseTab={onCloseTab}
        onCloseAround={onCloseAround}
        onClose={nothing}
      />,
    );
  });
}

beforeEach(() => {
  onCloseTab.mockClear();
  onCloseAround.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("TabContextMenu", () => {
  it("closes a tab that isn't pinned", async () => {
    await render(false);
    await act(async () => close().click());
    expect(onCloseTab).toHaveBeenCalledOnce();
  });

  it("says how many tabs closing around this one takes", async () => {
    await render(false, 5, 4);
    const [right, others] = [...document.querySelectorAll("button")].filter((b) => b.textContent!.includes("tabs"));
    expect([right.textContent, others.textContent]).toEqual(["Close tabs to the right4", "Close other tabs5"]);
    await act(async () => right.click());
    await act(async () => others.click());
    expect(onCloseAround.mock.calls).toEqual([["right"], ["others"]]);
  });

  it("offers nothing to the right of the last tab", async () => {
    await render(false, 2, 0);
    const [right, others] = [...document.querySelectorAll("button")].filter((b) => b.textContent!.includes("tabs"));
    expect([right.disabled, right.textContent, right.title]).toEqual([
      true,
      "Close tabs to the right",
      "No unpinned tabs to the right",
    ]);
    expect(others.disabled).toBe(false);
  });

  it("doesn't offer to close a pinned tab, and says what to do", async () => {
    await render(true);
    expect(close().disabled).toBe(true);
    expect(close().title).toBe("Unpin the tab to close it");
  });
});
