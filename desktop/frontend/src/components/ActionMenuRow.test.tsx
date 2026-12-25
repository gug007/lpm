// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActionInfo } from "../types";

vi.mock("../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../platform")>()),
  isMac: false,
}));

const { ActionMenuRow } = await import("./ActionMenuRow");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (over: Partial<ActionInfo>) =>
  act(() =>
    root.render(
      <ActionMenuRow
        child={{ name: "deploy:prod", label: "Production", cmd: "deploy prod", ...over } as ActionInfo}
        onRun={vi.fn()}
        onDrill={vi.fn()}
      />,
    ),
  );

it("shows an item's shortcut, in the platform's words", () => {
  show({ shortcut: "cmd+p" });
  expect(container.textContent).toBe("ProductionCtrl+Shift+P");
});

it("shows it on an item with a menu of its own too, but not on a plain menu", () => {
  const children = [{ name: "deploy:prod:eu", label: "EU", cmd: "eu" }] as ActionInfo[];
  show({ shortcut: "cmd+p", children });
  expect(container.textContent).toBe("ProductionCtrl+Shift+P");
  show({ shortcut: "cmd+p", children, cmd: "" });
  expect(container.textContent).toBe("Production");
});

it("leaves the row alone without one", () => {
  show({});
  expect(container.textContent).toBe("Production");
});
