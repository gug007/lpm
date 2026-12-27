import { describe, expect, it } from "vitest";
import { forkNumbers, nextFork } from "./forkNumbers";
import { makeTerminal, type TabFork, type TerminalInstance } from "./paneTree";

const tab = (id: string, forkOf?: Partial<TabFork>) =>
  makeTerminal(id, "Claude", { historyKey: `key-${id}`, forkOf: forkOf && { label: "Claude", at: 1, ...forkOf } });

function fork(source: TerminalInstance, id: string, tabs: TerminalInstance[], at = tabs.length): TerminalInstance {
  return tab(id, { tab: source.historyKey, at, ...nextFork(source, tabs) });
}

describe("fork numbers", () => {
  it("counts the forks of a conversation, and gives the original none", () => {
    const original = tab("a");
    const one = fork(original, "f1", [original]);
    const two = fork(original, "f2", [original, one]);
    expect(forkNumbers([original, two, one])).toEqual({ f1: 1, f2: 2 });
  });

  it("counts a fork of a fork with the others", () => {
    const original = tab("a");
    const one = fork(original, "f1", [original]);
    const nested = fork(one, "f1-1", [original, one]);
    const two = fork(original, "f2", [original, one, nested]);
    expect(forkNumbers([original, one, nested, two])).toEqual({ f1: 1, "f1-1": 2, f2: 3 });
  });

  it("keeps each fork's number once the original or another fork is closed", () => {
    const original = tab("a");
    const one = fork(original, "f1", [original]);
    const two = fork(original, "f2", [original, one]);
    expect(forkNumbers([two])).toEqual({ f2: 2 });
    const nested = fork(two, "f2-1", [two]);
    expect(forkNumbers([two, nested])).toEqual({ f2: 2, "f2-1": 3 });
  });

  it("never gives two forks of one conversation the same number", () => {
    const original = tab("a");
    const reopened = tab("f-old", { tab: "key-a", root: "key-a", n: 1, at: 1 });
    const later = tab("f-new", { tab: "key-a", root: "key-a", n: 1, at: 2 });
    expect(forkNumbers([original, later, reopened])).toEqual({ "f-old": 1, "f-new": 2 });
  });

  it("numbers forks from before they had one in the order they were made", () => {
    const original = tab("a");
    const newer = tab("x", { tab: "key-a", at: 9 });
    const older = tab("y", { tab: "key-a", at: 3 });
    expect(forkNumbers([original, newer, older])).toEqual({ y: 1, x: 2 });
  });

  it("counts each conversation on its own", () => {
    const [a, b] = [tab("a"), tab("b")];
    const ofA = fork(a, "fa", [a, b]);
    const ofB = fork(b, "fb", [a, b, ofA]);
    expect(forkNumbers([a, b, ofA, ofB])).toEqual({ fa: 1, fb: 1 });
  });

  it("shows a paired computer's fork by the number it sends", () => {
    expect(forkNumbers([makeTerminal("peer", "Claude · fork 2", { hostFork: 2 })])).toEqual({ peer: 2 });
  });
});
