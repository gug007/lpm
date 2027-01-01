// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../store/settings", () => ({ getSettings: () => ({}), saveSettings: vi.fn() }));

import type { Findable } from "../components/terminal/paneFinder";
import { usePaneFind } from "./usePaneFind";

it("opens over a terminal, never over a tab with none in it", () => {
  const terminal = { findTarget: () => null, clearSearch: () => {}, setFilter: () => {}, find: () => "none" } as Findable;
  const columnsOf = (id: string) => (id === "shell" ? [terminal] : []);
  const viewOf = (id: string) => id;
  let find!: ReturnType<typeof usePaneFind>;
  const Harness = () => {
    find = usePaneFind({ columnsOf, viewOf });
    return null;
  };
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
  act(() => find.open("files"));
  expect(find.paneId).toBeNull();
  act(() => find.open("shell"));
  expect(find.paneId).toBe("shell");
  act(() => root.unmount());
});
