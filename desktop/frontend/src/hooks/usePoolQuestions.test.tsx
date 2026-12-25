// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import type { ClaudePool } from "../store/claudePool";
import { usePoolQuestions } from "./usePoolQuestions";

const NOW = 1_800_000_000_000;
const pool = {
  active: true,
  mode: "ask",
  paused: null,
  accounts: [],
  pools: [
    {
      key: "__main__",
      project: null,
      members: ["default", "work"],
      current: "default",
      pick: {
        id: "work",
        kind: "soonestReset",
        skipped: [
          { id: "default", skip: { kind: "hit", window: "weekly", resetsAt: NOW / 1000 + 90_000 } },
          { id: "work", skip: { kind: "hit", window: "fiveHour", resetsAt: NOW / 1000 + 45 } },
        ],
      },
    },
  ],
} as unknown as ClaudePool;

let root: Root;
let asked = 0;
const refresh = vi.fn();
function Probe({ seen }: { seen: boolean }) {
  asked = usePoolQuestions(pool, {}, seen, refresh).questions.length;
  return null;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  refresh.mockReset();
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("takes the question away once its account resets, and reads the pool again", () => {
  act(() => root.render(<Probe seen />));
  expect(asked).toBe(1);
  act(() => vi.advanceTimersByTime(30_000));
  expect([asked, refresh.mock.calls.length]).toEqual([1, 0]);
  act(() => vi.advanceTimersByTime(30_000));
  expect([asked, refresh.mock.calls.length]).toEqual([0, 1]);
});

it("keeps no timer while the sidebar is closed", () => {
  act(() => root.render(<Probe seen={false} />));
  expect(vi.getTimerCount()).toBe(0);
});
