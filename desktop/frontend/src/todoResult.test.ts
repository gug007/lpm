import { describe, expect, it } from "vitest";
import { actionLabel, answerOfRun, lastRunSince, lineTotals, prOfRun, ranFor, shownFiles, splitFiles } from "./todoResult";
import type { ActionInfo, PullRequestInfo } from "./types";

const file = (path: string, added: number, removed = 0) => ({ path, added, removed });

describe("shownFiles", () => {
  it("lists the most changed first", () => {
    const { shown, more } = shownFiles([file("a.ts", 1), file("b.ts", 9, 3), file("c.ts", 4)]);
    expect(shown.map((f) => f.path)).toEqual(["b.ts", "c.ts", "a.ts"]);
    expect(more).toBe(0);
  });

  it("shows one past the cap whole rather than as one more", () => {
    const files = ["a", "b", "c", "d", "e"].map((p) => file(p, 1));
    expect(shownFiles(files, 4)).toEqual({ shown: files, more: 0 });
  });

  it("folds the rest past the cap", () => {
    const files = ["a", "b", "c", "d", "e", "f"].map((p) => file(p, 1));
    const { shown, more } = shownFiles(files, 4);
    expect(shown).toHaveLength(4);
    expect(more).toBe(2);
  });
});

describe("lineTotals", () => {
  it("adds every file's lines", () => {
    expect(lineTotals([file("a", 3, 1), file("b", 2, 5)])).toEqual({ added: 5, removed: 6 });
  });
});

describe("lastRunSince", () => {
  const marks = {
    "saas-app/test": { ok: false, at: 200 },
    "saas-app/lint": { ok: true, at: 300 },
    "saas-app/build": { ok: true, at: 50 },
    "saas-app-k2/test": { ok: true, at: 400 },
  };

  it("takes the newest run of the project since the to-do started", () => {
    expect(lastRunSince(marks, "saas-app", 100)).toEqual({ name: "lint", ok: true, at: 300 });
  });

  it("leaves out runs from before it started and other projects", () => {
    expect(lastRunSince(marks, "saas-app", 350)).toBeNull();
    expect(lastRunSince(marks, "saas-app-k2", 0)).toEqual({ name: "test", ok: true, at: 400 });
  });
});

describe("actionLabel", () => {
  const action = (name: string, label: string, children?: ActionInfo[]) =>
    ({ name, label, cmd: "", confirm: false, display: "header", children }) as ActionInfo;

  it("names an action by its label, a nested one too", () => {
    const actions = [action("test", "Run Tests"), action("deploy", "Deploy", [action("deploy-prod", "Production")])];
    expect(actionLabel(actions, "test")).toBe("Run Tests");
    expect(actionLabel(actions, "deploy-prod")).toBe("Production");
  });

  it("falls back to the name for an action it doesn't know", () => {
    expect(actionLabel([], "gone")).toBe("gone");
  });
});

describe("splitFiles", () => {
  const files = [file("a.ts", 1), file("b.ts", 2)];

  it("keeps what was changed before the run apart from its own", () => {
    const run = { files: [file("b.ts", 1)], before: ["a.ts", "b.ts"] };
    expect(splitFiles(files, run)).toEqual({ own: [file("b.ts", 1)], others: [file("a.ts", 1)], before: true });
  });

  it("doesn't call a file changed since the run earlier than it", () => {
    expect(splitFiles(files, { files: [], before: ["a.ts"] })).toEqual({ own: [], others: files, before: false });
  });

  it("lists every file when nothing tells them apart", () => {
    expect(splitFiles(files, null)).toEqual({ own: files, others: [], before: false });
  });
});

describe("answerOfRun", () => {
  const given = [
    { text: "Something else", at: 90_000 },
    { text: "Done", at: 20_000 },
  ];

  it("is the last one before the run ended, not what the chat said since", () => {
    expect(answerOfRun(given, 21_000)).toBe("Done");
    expect(answerOfRun(given, 0)).toBe("Something else");
    expect(answerOfRun(given, 1_000)).toBeNull();
  });
});

describe("prOfRun", () => {
  const pr = (over: Partial<PullRequestInfo>): PullRequestInfo =>
    ({ number: 42, url: "", state: "OPEN", title: "", isDraft: false, ...over }) as PullRequestInfo;
  const ran = { files: [file("a.ts", 1)], before: [] };

  it("is the branch's open one, and a merged one that took the run's changes", () => {
    expect(prOfRun(pr({}), [file("a.ts", 1)], ran)?.number).toBe(42);
    expect(prOfRun(pr({ state: "MERGED" }), [], ran)?.number).toBe(42);
  });

  it("isn't one merged before there was anything to put in it", () => {
    expect(prOfRun(pr({ state: "MERGED" }), [file("a.ts", 1)], ran)).toBeNull();
    expect(prOfRun(pr({ state: "MERGED" }), [], { files: [], before: [] })).toBeNull();
    expect(prOfRun(pr({ state: "CLOSED" }), [], ran)).toBeNull();
  });
});

describe("ranFor", () => {
  it("reads in minutes, then hours", () => {
    expect([0, 20_000, 360_000, 7_500_000, 7_200_000].map(ranFor)).toEqual(["", "1 min", "6 min", "2h 5m", "2h"]);
  });
});
