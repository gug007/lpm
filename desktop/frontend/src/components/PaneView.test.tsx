// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return Object.fromEntries(names.map((name) => [name, async () => null]));
});
vi.mock("./InteractiveTab", () => ({ InteractiveTab: () => null }));
vi.mock("./TerminalComposer", () => ({
  TerminalComposer: ({ terminalId }: { terminalId: string }) => <p data-composer>{terminalId}</p>,
}));
vi.mock("./terminal/TerminalStorageFull", () => ({
  TerminalStorageFull: ({ id }: { id: string }) => <p data-storage>{id}</p>,
}));

import type { PaneLeaf } from "../paneTree";
import { PaneView, type PaneViewProps } from "./PaneView";

const pane = (activeTabIdx: number): PaneLeaf => ({
  kind: "leaf",
  id: "p1",
  tabs: ["t1", "t2", "t3"].map((id) => ({ id, label: id })),
  activeTabIdx,
});
const props = {
  projectName: "web",
  projectLabel: "web",
  visible: true,
  focused: true,
  composerOpen: true,
  interactiveCwd: "/web",
  allTerminals: [],
  fontSize: 13,
  layouts: { capture: () => null, open: () => {}, services: [] },
  newTabProject: { name: "web", actions: [] },
} as unknown as PaneViewProps;

let host: HTMLDivElement;
let root: Root;
const show = (tab: number, more: Partial<PaneViewProps> = {}) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <PaneView {...props} pane={pane(tab)} {...more} />
      </QueryClientProvider>,
    ),
  );
const under = (what: string) => [...host.querySelectorAll(`[data-${what}]`)].map((el) => el.textContent);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it("shows only the open tab's prompt box and disk notice under the terminal", async () => {
  for (const [at, id] of ["t1", "t2", "t3"].entries()) {
    await show(at);
    expect(under("composer")).toEqual([id]);
    expect(under("storage")).toEqual([id]);
  }
});

it("searches terminals only, so its bar is gone over a tab of another kind", async () => {
  const mixed = pane(0);
  mixed.tabs = [mixed.tabs[0], { id: "m", label: "Memory", kind: "memory" }];
  const bar = () => host.querySelector('input[placeholder^="Find"]');
  const searching = { searchActive: true, searchRequest: { seed: "", n: 0 }, onFindInPane: () => {}, onFilterInPane: () => {}, onWatchFindInPane: () => () => {} } as unknown as Partial<PaneViewProps>;
  await show(0, { ...searching, pane: mixed });
  expect(bar()).not.toBeNull();
  await show(1, { ...searching, pane: { ...mixed, activeTabIdx: 1 } });
  expect(bar()).toBeNull();
});
