import { beforeEach, expect, it } from "vitest";
import { forgetAskedStep, noteAskedStep, useAskedStep } from "./askedStep";

beforeEach(() => useAskedStep.setState({ asked: {}, answeredAt: {} }));

it("keeps the step asked about, and when it was let go on", () => {
  noteAskedStep("t", "a", 1);
  expect(useAskedStep.getState()).toEqual({ asked: { t: "a" }, answeredAt: {} });
  noteAskedStep("t", "b", 5);
  expect(useAskedStep.getState()).toEqual({ asked: { t: "b" }, answeredAt: { a: 5 } });
  noteAskedStep("t", undefined, 9);
  expect(useAskedStep.getState()).toEqual({ asked: {}, answeredAt: { a: 5, b: 9 } });
});

it("takes an answer back when the same step is asked about again", () => {
  noteAskedStep("t", "a", 1);
  noteAskedStep("t", undefined, 2);
  noteAskedStep("t", "a", 3);
  expect(useAskedStep.getState()).toEqual({ asked: { t: "a" }, answeredAt: {} });
});

it("doesn't take a card put away for an answer", () => {
  noteAskedStep("t", "a", 1);
  forgetAskedStep("t");
  expect(useAskedStep.getState()).toEqual({ asked: {}, answeredAt: {} });
});
