// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AIGeneration } from "./useAIGeneration";
import type { AIPicker } from "./useAIPicker";

const bridge = vi.hoisted(() => ({
  split: vi.fn(),
  commit: vi.fn(),
  parts: vi.fn(),
  file: vi.fn(),
  merge: vi.fn(),
  push: vi.fn(),
  toast: vi.fn(),
  loading: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  startFix: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  GenerateCommitSplit: bridge.split,
  GitCommitChecked: bridge.commit,
  GitCommitParts: bridge.parts,
  GitFileParts: bridge.file,
  GitMergeState: bridge.merge,
  GitPush: bridge.push,
}));
vi.mock("../notifications/toast", () => ({
  toast: Object.assign(bridge.toast, { success: bridge.success, error: bridge.error, loading: bridge.loading }),
}));
vi.mock("../pullConflict", () => ({ openConflicts: vi.fn(), undoPullAction: vi.fn() }));
vi.mock("../pushNextSteps", () => ({ announcePush: bridge.success }));
vi.mock("../store/settings", () => ({ getSettings: () => ({}) }));
vi.mock("../ciFix", () => ({
  fixTabs: () => [],
  preferredFixOption: () => ({ id: "claude", label: "Claude", agent: "claude" }),
  startFix: bridge.startFix,
}));

import type { FilePick } from "../commitParts";
import { useCommitSplit, type CommitSplit } from "./useCommitSplit";

const gen = { run: (fn: (id: string) => Promise<unknown>) => fn("gen-1") } as unknown as AIGeneration;
const ai = {
  selectedCLI: "claude",
  selectedModel: "",
  selectedEffort: "",
  selectedFast: false,
} as unknown as AIPicker;

let root: Root;
let host: HTMLDivElement;
let split: CommitSplit;

function Harness() {
  split = useCommitSplit("api", "/p/api", gen, ai);
  return null;
}

const TWO = [
  { message: "feat: a", files: ["a.ts"] },
  { message: "chore: b", files: ["b.json"] },
];

const DIFF = "@@ -1,3 +1,3 @@\n-one\n+uno\n two\n-three\n+tres\n";
const HOOK = { hook: "pre-commit", summary: "eslint · 1 error in b.json", output: "b.json", changed: [] as string[] };
const commitAll = async (...how: [boolean, boolean?]) => {
  let done = false;
  await act(async () => {
    done = await split.commitAll(...how);
  });
  return done;
};

beforeEach(() => {
  Object.values(bridge).forEach((fn) => fn.mockReset());
  bridge.merge.mockResolvedValue({ merging: false, source: "", files: [] });
  bridge.commit.mockResolvedValue(null);
  bridge.push.mockResolvedValue(undefined);
  host = document.createElement("div");
  root = createRoot(host);
  act(() => root.render(<Harness />));
});

afterEach(() => act(() => root.unmount()));

describe("useCommitSplit", () => {
  it("shows the groups the AI proposes", async () => {
    bridge.split.mockResolvedValue(TWO);
    await act(() => split.plan(["a.ts", "b.json"], "", vi.fn()));
    expect(bridge.split.mock.calls[0]).toEqual(["api", "/p/api", "claude", "", "", false, ["a.ts", "b.json"], "", "gen-1", []]);
    expect(split.groups).toEqual(TWO);
  });

  describe("with only some changes of a file picked", () => {
    const pick = (stamp: string): FilePick => ({
      path: "a.ts",
      stamp,
      ticked: new Set([1]),
      changes: [
        { oldStart: 1, newStart: 1, removed: ["one"], added: ["uno"] },
        { oldStart: 3, newStart: 3, removed: ["three"], added: ["tres"] },
      ],
    });
    const planned = async () => {
      bridge.split.mockResolvedValue([{ message: "feat: a", files: ["a.ts", "c.ts"] }, TWO[1]]);
      bridge.parts.mockResolvedValue(null);
      await act(() => split.plan(["b.json", "c.ts"], "", vi.fn(), [pick("1:2")]));
    };
    const file = (stamp: string, diff = DIFF) => ({ stamp, diff, parts: 2, modeChanged: false });
    const picked = (stamp: string) => [{ path: "a.ts", stamp, parts: [1] }];

    it("commits those and leaves the rest", async () => {
      bridge.file.mockResolvedValue(file("1:2"));
      await planned();
      expect(bridge.split.mock.calls[0].slice(6)).toEqual([["b.json", "c.ts"], "", "gen-1", picked("1:2")]);
      expect([...split.picks.keys()]).toEqual(["a.ts"]);
      await commitAll(false);
      expect(bridge.parts.mock.calls).toEqual([["/p/api", "feat: a", ["c.ts"], picked("1:2"), null, false]]);
      expect(bridge.commit.mock.calls).toEqual([["/p/api", "chore: b", ["b.json"], null, false]]);
    });

    it("tries again with the same changes after a hook reformatted the file", async () => {
      bridge.file.mockResolvedValueOnce(file("1:2")).mockResolvedValue(file("3:4", DIFF.replace("+tres", "+tres;")));
      await planned();
      bridge.parts.mockResolvedValueOnce({ ...HOOK, changed: ["a.ts"] });
      await commitAll(false);
      expect(split.hook.stopped?.failure.changed).toEqual(["a.ts"]);
      await commitAll(false);
      expect(bridge.parts.mock.calls.map((call) => call[3])).toEqual([picked("1:2"), picked("3:4")]);
    });

    it("commits nothing once a tick has no change to go to", async () => {
      bridge.file.mockResolvedValue(file("3:4", DIFF.replace("+tres", "+drei")));
      await planned();
      await expect(commitAll(false)).resolves.toBe(false);
      await expect(commitAll(false)).resolves.toBe(false);
      expect(bridge.parts).not.toHaveBeenCalled();
      expect(bridge.commit).not.toHaveBeenCalled();
      expect(bridge.error).toHaveBeenCalledWith("a.ts changed. Check which of its changes are ticked.");
    });
  });

  it("fills the plain commit's message when the changes are one topic", async () => {
    bridge.split.mockResolvedValue([{ message: "fix: one thing", files: ["a.ts", "b.ts"] }]);
    const onSingle = vi.fn();
    await act(() => split.plan(["a.ts", "b.ts"], "", onSingle));
    expect(onSingle).toHaveBeenCalledWith("fix: one thing");
    expect(split.groups).toBeNull();
  });

  it("refuses to split a merge", async () => {
    bridge.merge.mockResolvedValue({ merging: true, source: "main", files: [] });
    await act(() => split.plan(["a.ts", "b.ts"], "", vi.fn()));
    expect(bridge.split).not.toHaveBeenCalled();
    expect(bridge.error).toHaveBeenCalledWith("Finish the merge first. A merge commit can't be split.");
  });

  it("commits each group in order", async () => {
    act(() => split.setGroups(TWO));
    let done = false;
    await act(async () => {
      done = await split.commitAll(false);
    });
    expect(done).toBe(true);
    expect(bridge.commit.mock.calls).toEqual([
      ["/p/api", "feat: a", ["a.ts"], null, false],
      ["/p/api", "chore: b", ["b.json"], null, false],
    ]);
    expect(bridge.success).toHaveBeenCalledWith("Committed 2 commits");
  });

  it("keeps the groups that didn't land when one fails", async () => {
    bridge.commit.mockResolvedValueOnce(null).mockRejectedValueOnce("nothing to commit");
    act(() => split.setGroups(TWO));
    let done = true;
    await act(async () => {
      done = await split.commitAll(false);
    });
    expect(done).toBe(false);
    expect(split.groups).toEqual([TWO[1]]);
    expect(bridge.error).toHaveBeenCalledWith("Committed 1 of 2. The next commit failed: nothing to commit");
  });

  describe("stopped by a hook", () => {
    const stopSecond = async (andPush = false) => {
      bridge.commit.mockResolvedValueOnce(null).mockResolvedValueOnce(HOOK);
      act(() => split.setGroups(TWO));
      await commitAll(andPush);
      bridge.commit.mockClear();
    };

    it("says which commit it was, without a toast", async () => {
      await stopSecond();
      expect(split.groups).toEqual([TWO[1]]);
      expect(split.landed).toBe(1);
      expect(split.hook.stopped).toMatchObject({ failure: HOOK, message: "chore: b", files: ["b.json"] });
      expect(bridge.error).not.toHaveBeenCalled();
    });

    it("goes on from that commit and pushes when that was asked for", async () => {
      await stopSecond(true);
      expect(bridge.push).not.toHaveBeenCalled();
      await expect(commitAll(split.hook.stopped!.andPush)).resolves.toBe(true);
      expect(bridge.commit.mock.calls).toEqual([["/p/api", "chore: b", ["b.json"], null, false]]);
      expect(bridge.push).toHaveBeenCalledTimes(1);
      expect(bridge.success).toHaveBeenCalledWith("Committed 2 commits and pushed", "/p/api", { id: undefined });
    });

    it("skips the hooks for that commit alone", async () => {
      bridge.commit.mockResolvedValueOnce(HOOK);
      act(() => split.setGroups(TWO));
      await commitAll(false);
      bridge.commit.mockClear();
      await commitAll(false, true);
      expect(bridge.commit.mock.calls.map((call) => call[4])).toEqual([true, false]);
    });

    it("waits for the agent fixing it, which leaves the commit to the person", async () => {
      await stopSecond();
      act(() => split.hook.startFixing(true));
      expect(split.hook.stopped?.fixing).toBe("Claude");
      expect(bridge.startFix.mock.calls[0][2]).toContain("leave the changes uncommitted, so I can commit again.");
    });

    it("forgets the stop once that commit's last file moves to another", async () => {
      bridge.commit.mockResolvedValueOnce(HOOK);
      act(() => split.setGroups(TWO));
      await commitAll(false);
      act(() => split.move("b.json", 2));
      expect(split.hook.stopped).not.toBeNull();
      act(() => split.move("a.ts", 1));
      expect(split.hook.stopped).toBeNull();
    });
  });

  it("says the commits landed when only the push fails", async () => {
    bridge.push.mockRejectedValue("rejected");
    act(() => split.setGroups(TWO));
    let done = false;
    await act(async () => {
      done = await split.commitAll(true);
    });
    expect(done).toBe(true);
    expect(bridge.error).toHaveBeenCalledWith(
      "Committed 2 commits, but not pushed",
      expect.objectContaining({ description: "rejected", retry: expect.any(Function) }),
    );
  });

  it("offers Pull and push when origin has commits the push lacks", async () => {
    bridge.push.mockRejectedValue("origin/main has commits you don't have yet. Pull first, then push.");
    act(() => split.setGroups(TWO));
    await act(async () => {
      await split.commitAll(true);
    });
    expect(bridge.error).toHaveBeenCalledWith(
      expect.stringContaining("but not pushed"),
      expect.objectContaining({ action: expect.objectContaining({ label: "Pull and push" }) }),
    );
  });
});
