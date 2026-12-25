// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ focus: vi.fn(async () => {}), emit: vi.fn() }));
vi.mock("../../bridge/commands", () => ({ FocusMainWindow: h.focus }));
vi.mock("../../bridge/runtime", () => ({ EventsEmit: h.emit, EventsOn: vi.fn() }));

import { BrowserMirrorPlaceholder } from "./BrowserMirrorPlaceholder";

it("brings the main window forward on that project's Browser tab", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<BrowserMirrorPlaceholder projectName="shop" tabId="browser-3" />));
  act(() => container.querySelector("button")!.click());
  expect(h.focus).toHaveBeenCalledTimes(1);
  expect(h.emit).toHaveBeenCalledWith("focus-main-terminal", { projectName: "shop", terminalId: "browser-3" });
  act(() => root.unmount());
});
