import { beforeEach, expect, it, vi } from "vitest";

const show = vi.hoisted(() => vi.fn());
vi.mock("./openLinks", () => ({ showTab: show }));

import { restoreCarriedOutput } from "./components/terminal/carriedOutput";
import { openKeptQuickTerminal } from "./keptQuickTerminal";
import { useAppStore } from "./store/app";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

const kept = { id: "__global__-4", project: "shop", folder: "/p/shop/web", historyKey: "k1" };

beforeEach(() => {
  show.mockClear();
  useAppStore.setState({ pendingTakeIns: [] });
});

it("gives the running shell to its project and shows it", () => {
  openKeptQuickTerminal(kept);
  const [tab] = useAppStore.getState().takeTakeIns("shop");
  expect(tab).toMatchObject({ id: kept.id, cwd: "/p/shop/web", historyKey: "k1" });
  expect(show).toHaveBeenCalledWith("shop", expect.any(Function));
  const isIt = show.mock.calls[0][1];
  expect(isIt({ id: kept.id })).toBe(true);
  expect(isIt({ id: "shop-1" })).toBe(false);
});

it("goes to Terminals when the folder is no project's, with the screen it had", () => {
  openKeptQuickTerminal({ ...kept, project: GLOBAL_TERMINALS_KEY, folder: null, output: { data: "Ready", cols: 90, rows: 20 } });
  expect(useAppStore.getState().takeTakeIns(GLOBAL_TERMINALS_KEY)).toHaveLength(1);
  const term = { resize: vi.fn(), write: vi.fn() };
  restoreCarriedOutput(kept.id, term as never);
  expect(term.resize).toHaveBeenCalledWith(90, 20);
  expect(term.write).toHaveBeenCalledWith("Ready");
});
