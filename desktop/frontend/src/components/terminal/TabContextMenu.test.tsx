// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabContextMenu } from "./TabContextMenu";

let host: HTMLDivElement;
let root: Root;
const onCloseTab = vi.fn();
const nothing = () => {};

const close = () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Close") && !b.textContent.includes("Other"))!;

async function render(pinned: boolean) {
  await act(async () => {
    root.render(
      <TabContextMenu
        x={0}
        y={0}
        pinned={pinned}
        canFork={false}
        canForkCopy={false}
        canCloseOthers={false}
        canRestoreSessionTitle={false}
        canShare={false}
        onShare={nothing}
        onRename={nothing}
        onRestoreSessionTitle={nothing}
        onTogglePin={nothing}
        onFork={nothing}
        onForkCopy={nothing}
        onCloseTab={onCloseTab}
        onCloseOthers={nothing}
        onClose={nothing}
      />,
    );
  });
}

beforeEach(() => {
  onCloseTab.mockClear();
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

  it("doesn't offer to close a pinned tab, and says what to do", async () => {
    await render(true);
    expect(close().disabled).toBe(true);
    expect(close().title).toBe("Unpin the tab to close it");
  });
});
