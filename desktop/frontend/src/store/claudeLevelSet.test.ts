import { expect, it, vi } from "vitest";
import { claudeSwitched, noteClaudeSwitch } from "./claudeLevelSet";

it("keeps when each half was switched apart from the other", () => {
  vi.useFakeTimers({ now: 1000 });
  noteClaudeSwitch("t1", "model", "opus");
  vi.setSystemTime(2000);
  noteClaudeSwitch("t1", "effort", "low");
  expect(claudeSwitched("t1", "model")).toEqual({ value: "opus", at: 1000 });
  expect(claudeSwitched("t1", "effort")).toEqual({ value: "low", at: 2000 });
  expect(claudeSwitched("t2", "model")).toBeUndefined();
  vi.useRealTimers();
});
