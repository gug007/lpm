import { beforeEach, describe, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({ files: vi.fn(), diff: vi.fn() }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  GitChangedFiles: git.files,
  GitDiff: git.diff,
}));

import { findChips } from "../components/composerChips";
import { fencedBlock } from "../mentionGitCapture";
import { forgetChips, rememberChip } from "../store/composerChipMemory";
import { keepChangesFresh, readFreshChanges } from "./freshChanges";

const OLD = fencedBlock("Uncommitted changes (2 files)", "diff --git a/a.ts b/a.ts\n+old\ndiff --git a/b.ts b/b.ts\n+old", "diff");
const PROMPT = `Review ${OLD}and list the riskiest first`;
const WAITING = "Review Uncommitted changes (read when sent)\nand list the riskiest first";

beforeEach(() => {
  forgetChips("t1");
  git.files.mockReset().mockResolvedValue([{ path: "a.ts" }, { path: "c.ts" }]);
  git.diff.mockReset().mockImplementation(async (_cwd: string, files: string[]) => files.map((f) => `diff --git a/${f} b/${f}\n+new`).join("\n"));
});

describe("keepChangesFresh", () => {
  it("keeps the uncommitted changes as a mention, and what else was captured as it is", () => {
    const logs = fencedBlock("api service logs", "GET /");
    const branch = fencedBlock("Changes on this branch since main (1 file)", "diff --git a/a.ts b/a.ts\n+x", "diff");
    expect(keepChangesFresh(PROMPT, "t1")).toBe(WAITING);
    expect(keepChangesFresh(`${logs}${branch}`, "t1")).toBe(`${logs}${branch}`);
    expect(keepChangesFresh(WAITING, "t1")).toBe(WAITING);
  });

  it("names the files that were unticked", () => {
    rememberChip("t1", OLD, {
      kind: "diff",
      label: "Uncommitted changes",
      source: { files: ["a.ts", "b.ts"], allFiles: ["a.ts", "b.ts", "c.ts", "my file.ts"] },
    });
    const kept = keepChangesFresh(PROMPT, "t1");
    expect(kept).toContain("(read when sent, without `c.ts`, `my file.ts`)");
    const [chip] = findChips(kept, { projects: new Map(), saved: new Map() });
    expect(chip.spec).toMatchObject({ kind: "diff", detail: "read when sent", source: { leftOut: ["c.ts", "my file.ts"] } });
  });

  it("leaves a diff shown as text on purpose alone", () => {
    rememberChip("t1", OLD, { kind: "diff", label: "Uncommitted changes", asText: true });
    expect(keepChangesFresh(PROMPT, "t1")).toBe(PROMPT);
  });
});

describe("readFreshChanges", () => {
  it("reads the diff as it is now", async () => {
    const sent = await readFreshChanges(WAITING, "/repo");
    expect(git.diff).toHaveBeenCalledWith("/repo", ["a.ts", "c.ts"]);
    expect(sent).toMatch(/^Review Uncommitted changes \(2 files\):\n```diff\n[^]*\+new\n```\nand list the riskiest first$/);
  });

  it("still leaves out the files that were unticked", async () => {
    await readFreshChanges("Uncommitted changes (read when sent, without `c.ts`)\n", "/repo");
    expect(git.diff).toHaveBeenCalledWith("/repo", ["a.ts"]);
  });

  it("says so when there is nothing left to commit, or it can't be read", async () => {
    git.files.mockResolvedValueOnce([]);
    expect(await readFreshChanges(WAITING, "/repo")).toContain("nothing was left to commit when this was sent.\nand list");
    git.files.mockResolvedValueOnce([{ path: "c.ts" }]);
    expect(await readFreshChanges("Uncommitted changes (read when sent, without `c.ts`)\n", "/repo")).toContain("only files left out on purpose");
    git.files.mockRejectedValueOnce("offline");
    expect(await readFreshChanges(WAITING, "/repo")).toContain("read them with git");
  });

  it("leaves any other prompt untouched, asking nothing", async () => {
    expect(await readFreshChanges(PROMPT, "/repo")).toBe(PROMPT);
    expect(git.files).not.toHaveBeenCalled();
  });
});
