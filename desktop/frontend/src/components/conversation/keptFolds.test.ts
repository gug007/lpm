import { expect, it, vi } from "vitest";
import { editKey, KeptFolds } from "./keptFolds";

it("puts back what the reader opened when shut, and what they shut too when reset", () => {
  const kept = new KeptFolds();
  const told = vi.fn();
  kept.set("work:a", false);
  kept.set("step:b", true);
  kept.set(editKey("p"), true);
  kept.subscribe(told);

  kept.shut();
  expect([kept.get("work:a"), kept.get("step:b"), kept.get(editKey("p"))]).toEqual([false, undefined, true]);
  expect(told).toHaveBeenCalledTimes(1);

  kept.reset();
  expect([kept.get("work:a"), kept.get(editKey("p"))]).toEqual([undefined, true]);
  expect(told).toHaveBeenCalledTimes(2);

  kept.reset();
  expect(told).toHaveBeenCalledTimes(2);
});

it("tells of a turn's work opening, which can change the rows drawn, and not of a step", () => {
  const kept = new KeptFolds();
  const told = vi.fn();
  kept.subscribe(told);
  kept.set("step:b", true);
  expect(told).not.toHaveBeenCalled();
  kept.set("work:a", true);
  expect(told).toHaveBeenCalledTimes(1);
});

it("copies what's open for the chat's next showing, without a prompt being edited", () => {
  const kept = new KeptFolds();
  kept.set("work:a", false);
  kept.set("step:b", true);
  kept.set(editKey("p"), true);
  const copy = kept.copy();
  expect([copy.get("work:a"), copy.get("step:b"), copy.get(editKey("p"))]).toEqual([false, true, undefined]);
  kept.shut();
  expect(copy.get("step:b")).toBe(true);
});
