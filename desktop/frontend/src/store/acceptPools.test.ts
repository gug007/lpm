import { beforeEach, expect, it, vi } from "vitest";

const error = vi.hoisted(() => vi.fn());
vi.mock("../notifications/toast", () => ({ toast: { error } }));
vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { acceptPools } from "./acceptPools";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import type { ClaudePool, PoolView } from "./claudePool";

const view = (project: string | null): PoolView => ({
  key: project ? `project:${project}` : "__main__",
  project,
  members: ["default", "personal"],
  current: "default",
  pick: { id: "personal", kind: "first", skipped: [] },
});
const views = [view(null), view("saas"), view("docs")];
const moved = (key: string, current = "personal") =>
  ({ accounts: [], pools: views.map((v) => (v.key === key ? { ...v, current } : v)) }) as unknown as ClaudePool;

beforeEach(() => {
  error.mockReset();
  useAccountsStore.setState({ accounts: [{ id: "personal", label: "Personal" }] });
  useAppStore.setState({ projects: [{ name: "saas", label: "SaaS app" }] as never });
});

it("answers every pool and says nothing when all of them switched", async () => {
  const accept = vi.fn(async (key: string) => moved(key));
  await acceptPools(views, "personal", accept);
  expect(accept.mock.calls.map(([key]) => key)).toEqual(["__main__", "project:saas", "project:docs"]);
  expect(error).not.toHaveBeenCalled();
});

it("goes on past a pool that fails and names it", async () => {
  const accept = vi.fn(async (key: string) => {
    if (key === "project:saas") throw "Account switching is paused.";
    return moved(key);
  });
  await acceptPools(views, "personal", accept);
  expect(accept).toHaveBeenCalledTimes(3);
  expect(error.mock.calls).toEqual([
    ["SaaS app didn't switch to Personal", { description: "Account switching is paused." }],
  ]);
});

it("says so when the pick changed before the click", async () => {
  await acceptPools([view(null)], "personal", async (key) => moved(key, "default"), { machine: "Studio" });
  expect(error.mock.calls).toEqual([
    [
      "New Claude sessions on Studio didn't switch to Personal",
      { description: "Its limits changed meanwhile: new sessions start on Main login." },
    ],
  ]);
});
