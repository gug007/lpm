import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ GitFileParts: vi.fn() }));
vi.mock("../bridge/commands", () => bridge);

import { carryPick, leavesSome, pickedLines, readFileChanges, rereadPicks, toPickedParts, type FilePick } from "./commitParts";

const BILLING = `@@ -12,5 +12,6 @@ export async function createSubscription(
 a
-  const price = PRICES[plan];
+  const price = PRICES[plan] ?? PRICES.starter;
 b
 c
+    trial_period_days: 14,
 d
`;

const file = (diff: string, parts: number, stamp = "1:2") => ({ stamp, diff, parts, modeChanged: false });
const read = (diff: string, parts: number, stamp?: string) => readFileChanges(file(diff, parts, stamp))!;
const pick = (diff: string, parts: number, ticked: number[], stamp?: string): FilePick => {
  const { stamp: at, changes } = read(diff, parts, stamp);
  return { path: "billing.ts", stamp: at, ticked: new Set(ticked), changes };
};

beforeEach(() => vi.clearAllMocks());

describe("readFileChanges", () => {
  it("finds each run of changed lines, on the lines it has on both sides", () => {
    const { changes, changeOf } = read(BILLING, 2);
    expect(changes).toMatchObject([
      { oldStart: 13, newStart: 13, removed: ["  const price = PRICES[plan];"] },
      { oldStart: 16, newStart: 16, removed: [], added: ["    trial_period_days: 14,"] },
    ]);
    expect(changeOf).toEqual([null, null, 0, 0, null, null, 1, null]);
  });

  it("keeps a last line without a newline in the one change", () => {
    const diff = "@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+c\n\\ No newline at end of file\n";
    expect(read(diff, 1).changes).toMatchObject([{ removed: ["b"], added: ["c"] }]);
  });

  it("reads a change at the very top of a file", () => {
    expect(read("@@ -1,2 +1,3 @@\n+new\n a\n b\n", 1).changes).toMatchObject([{ oldStart: 1, newStart: 1 }]);
  });

  it("gives up on a file it splits another way than lpm did", () => {
    expect(readFileChanges(file(BILLING, 3))).toBeNull();
  });
});

describe("a pick", () => {
  it("goes to the commit in order, with the versions it was made on", () => {
    expect(toPickedParts(pick(BILLING, 2, [1, 0]))).toEqual({ path: "billing.ts", stamp: "1:2", parts: [0, 1] });
  });

  it("counts only the ticked lines", () => {
    expect(pickedLines(pick(BILLING, 2, [0]))).toEqual({ added: 1, removed: 1 });
    expect(pickedLines(pick(BILLING, 2, [1]))).toEqual({ added: 1, removed: 0 });
    expect(leavesSome(pick(BILLING, 2, [1]))).toBe(true);
    expect(leavesSome(pick(BILLING, 2, [0, 1]))).toBe(false);
  });
});

describe("carryPick", () => {
  const WITH_ONE_ABOVE = `@@ -1,2 +1,3 @@
+import x
 p
 q
${BILLING}`;

  it("moves a tick with its change and leaves a new one unticked", () => {
    const { pick: next, lost } = carryPick(pick(BILLING, 2, [0]), read(WITH_ONE_ABOVE, 3, "1:3"), "text");
    expect([...next.ticked]).toEqual([1]);
    expect(next.stamp).toBe("1:3");
    expect(lost).toBe(false);
  });

  it("drops the tick of a change with other lines now, and says so", () => {
    const edited = read(BILLING.replace("PRICES.starter", "PRICES.pro"), 2, "1:3");
    const { pick: next, lost } = carryPick(pick(BILLING, 2, [0, 1]), edited, "text");
    expect([...next.ticked]).toEqual([1]);
    expect(lost).toBe(true);
  });

  it("follows a formatter by the place of the change", () => {
    const formatted = read(BILLING.replace("PRICES.starter;", "PRICES.starter"), 2, "1:3");
    const { pick: next, lost } = carryPick(pick(BILLING, 2, [0]), formatted, "place");
    expect([...next.ticked]).toEqual([0]);
    expect(lost).toBe(false);
  });
});

describe("rereadPicks", () => {
  it("tells the files that changed from those that didn't", async () => {
    const same = { ...pick(BILLING, 2, [0]), path: "same.ts" };
    const gone = { ...pick(BILLING, 2, [0]), path: "gone.ts" };
    const away = { ...pick(BILLING, 2, [0]), path: "away.ts" };
    bridge.GitFileParts.mockImplementation((_cwd: string, path: string) => {
      if (path === "same.ts") return Promise.resolve(file(BILLING, 2));
      if (path === "gone.ts") return Promise.resolve(null);
      return Promise.reject("the server is out of reach");
    });
    const found = await rereadPicks("/r", [same, gone, away], "text");
    expect(found).toEqual({ picks: [same, away], moved: ["gone.ts"], lost: ["gone.ts"] });
  });
});
