import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";
import { justAnswered, movingOn, noteAnswered } from "./answeredAsk";

const ask = (question: string, selected = 0): AgentDialog => ({
  question,
  details: [],
  options: ["Green", "Blue"].map((label, i) => ({
    key: String(i + 1),
    label,
    description: "",
    selected: i === selected,
    typed: false,
  })),
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("knows the question just answered while it stays drawn, its highlight on the way to the answer", () => {
  noteAnswered("t1", ask("Which color?"));
  expect(justAnswered("t1", ask("Which color?", 1))).toBe(true);
  expect(justAnswered("t1", ask("Which size?"))).toBe(false);
  expect(justAnswered("t2", ask("Which color?"))).toBe(false);
});

it("takes the same question for a new one once the old has had time to go", () => {
  noteAnswered("t1", ask("Which color?"));
  vi.advanceTimersByTime(5000);
  expect(justAnswered("t1", ask("Which color?"))).toBe(false);
});

it("holds a second answer while the first one's question is still drawn", () => {
  noteAnswered("t1", ask("Which color?"));
  expect(movingOn("t1", ask("Which color?", 1))).toBe(true);
  expect(movingOn("t1", ask("Which size?"))).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(movingOn("t1", ask("Which color?"))).toBe(false);
});

it("holds nothing back after a ticked box, whose question stays", () => {
  noteAnswered("t1", ask("Which features?"), false);
  expect(movingOn("t1", ask("Which features?"))).toBe(false);
  expect(justAnswered("t1", ask("Which features?"))).toBe(true);
});
