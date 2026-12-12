import { describe, expect, it } from "vitest";
import { makeTerminal } from "../paneTree";
import { forkMarksOf, type ForkMark } from "./forkMarks";
import { conversationRows } from "./rows";
import { forkWhen } from "./rowLabels";
import type { ConversationItem } from "./types";

const now = new Date(2026, 11, 2, 12, 0, 0).getTime();
const at = (minutes: number) => now + minutes * 60_000;
const prompt = (id: string, minutes: number): ConversationItem => ({ id, kind: "prompt", text: id, at: at(minutes) });
const text = (id: string, minutes: number): ConversationItem => ({ id, kind: "text", text: id, at: at(minutes) });
const ids = (items: ConversationItem[], forks: ForkMark[]) =>
  conversationRows(items, false, { now, forks }).map((row) => row.id);

const chat = [prompt("p1", -50), text("t1", -49), prompt("p2", -30), text("t2", -29), prompt("p3", -10), text("t3", -9)];

describe("fork marks in the rows", () => {
  it("puts a fork's mark before its first turn of its own", () => {
    const from: ForkMark = { id: "from", kind: "from", label: "Search", at: at(-20) };
    expect(ids(chat, [from])).toEqual(["p1", "t1", "p2", "t2", "fork:from", "p3", "t3"]);
  });

  it("puts the mark at the end while the fork has said nothing of its own", () => {
    const from: ForkMark = { id: "from", kind: "from", label: "Search", at: at(-5) };
    expect(ids(chat, [from]).at(-1)).toBe("fork:from");
  });

  it("marks the original after the turn the fork was cut at, though it went on before the fork", () => {
    const into: ForkMark = { id: "tab2", kind: "into", label: "Search · fork", at: at(-5), cut: "t1" };
    expect(ids(chat, [into])).toEqual(["p1", "t1", "fork:tab2", "p2", "t2", "p3", "t3"]);
  });

  it("leaves out a cut it hasn't read", () => {
    const into: ForkMark = { id: "tab2", kind: "into", label: "Search · fork", at: at(-40), cut: "gone" };
    expect(ids(chat, [into])).not.toContain("fork:tab2");
  });
});

describe("forkMarksOf", () => {
  const original = makeTerminal("t-orig", "Claude", { resumeCmd: "claude --resume aaaaaaaa-1111-4111-8111-111111111111" });
  const fork = makeTerminal("t-fork", "Claude · fork", {
    resumeCmd: "claude --resume bbbbbbbb-2222-4222-8222-222222222222",
    forkOf: { label: "Claude", at: 1000, from: "aaaaaaaa-1111-4111-8111-111111111111", cut: "entry-7" },
  });
  const other = makeTerminal("t-other", "Codex", { resumeCmd: "codex resume cccccccc-3333-4333-8333-333333333333" });
  const tabs = [original, fork, other];

  it("gives a fork the way back to the tab it branched from", () => {
    expect(forkMarksOf(fork, tabs)).toEqual([{ id: "from", kind: "from", label: "Claude", at: 1000, tab: "t-orig" }]);
  });

  it("gives the original a mark for each fork of it that's open", () => {
    expect(forkMarksOf(original, tabs)).toEqual([
      { id: "t-fork", kind: "into", label: "Claude · fork", at: 1000, cut: "entry-7", tab: "t-fork" },
    ]);
    expect(forkMarksOf(other, tabs)).toEqual([]);
  });

  it("still marks a fork whose original is closed, with no way back", () => {
    expect(forkMarksOf(fork, [fork])).toEqual([{ id: "from", kind: "from", label: "Claude", at: 1000, tab: undefined }]);
  });

  it("finds what an older fork branched from in its launch", () => {
    const older = makeTerminal("t-old", "Claude · fork", {
      startCmd: "claude --resume aaaaaaaa-1111-4111-8111-111111111111 --fork-session --session-id dddddddd-4444-4444-8444-444444444444",
      forkOf: { label: "Claude", at: 2000 },
    });
    expect(forkMarksOf(original, [original, older]).map((m) => m.id)).toEqual(["t-old"]);
  });
});

describe("forkWhen", () => {
  it("says the time today and the day before that", () => {
    expect(forkWhen(at(-30), now)).not.toMatch(/Today|Yesterday/);
    expect(forkWhen(at(-24 * 60), now)).toMatch(/^Yesterday /);
  });
});
