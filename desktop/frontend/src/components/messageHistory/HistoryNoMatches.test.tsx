// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HistoryFilter } from "../../store/messageHistory";

const queryHistory = vi.hoisted(() => vi.fn());
vi.mock("../../store/messageHistory", () => ({ HISTORY_PAGE_SIZE: 3, MESSAGE_HISTORY_KEY: "messageHistory", queryHistory }));

import { HistoryNoMatches } from "./HistoryNoMatches";

const filter: HistoryFilter = {
  scope: "project",
  terminalId: "hk",
  projectName: "app",
  terminalLabel: "Claude",
  collection: "drafts",
  search: "pricing",
};
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, at: 10 - i, seq: 10 - i }));

let container: HTMLDivElement;
let root: Root;
const onShowAll = vi.fn();

async function show(over: Partial<HistoryFilter> = {}) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <HistoryNoMatches filter={{ ...filter, ...over }} onShowAll={onShowAll} />
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((done) => setTimeout(done, 0)));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  queryHistory.mockReset();
  onShowAll.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("counts what the same search finds in every project, in the same collection", async () => {
  queryHistory.mockResolvedValue(rows(2));
  await show();
  expect(queryHistory.mock.calls.map(([asked]) => asked)).toEqual([{ ...filter, scope: "all" }]);
  expect(container.textContent).toContain("Nothing in this project matches “pricing”.");
  const button = container.querySelector("button")!;
  expect(button.textContent).toBe("Show 2 matches in other projects");
  act(() => button.click());
  expect(onShowAll).toHaveBeenCalledTimes(1);
});

it("says there are more than one page of them", async () => {
  queryHistory.mockResolvedValue(rows(3));
  await show();
  expect(container.querySelector("button")!.textContent).toBe("Show 3+ matches in other projects");
});

it("suggests another search when nothing matches anywhere", async () => {
  queryHistory.mockResolvedValue([]);
  await show();
  expect(container.textContent).toContain("Nothing matches “pricing”. Try a different search.");
  expect(container.querySelector("button")).toBeNull();
});

it("says every word has to be there when there are several", async () => {
  queryHistory.mockResolvedValue([]);
  await show({ search: "webhook retry" });
  expect(container.textContent).toContain("Nothing has all of these words. Try fewer of them.");
  await show({ search: '"webhook retry"' });
  expect(container.textContent).toContain("Try a different search.");
});

it("asks for nothing more when every project was searched already", async () => {
  await show({ scope: "all" });
  expect(queryHistory).not.toHaveBeenCalled();
  expect(container.textContent).toContain("Try a different search.");
});
