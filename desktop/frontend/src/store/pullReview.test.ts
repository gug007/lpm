// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pullNotesKey } from "../pullReview";
import type { PullChanges } from "../pulls";

const api = vi.hoisted(() => ({
  submit: vi.fn(),
  diffs: vi.fn(),
}));
vi.mock("../../bridge/commands", async (actual) => ({
  ...(await actual<object>()),
  SubmitPullRequestReview: api.submit,
  GitFileDiffs: api.diffs,
}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: vi.fn(() => () => {}) }));
const said = vi.hoisted(() => [] as string[]);
vi.mock("../notifications/toast", () => {
  const say = (message: string, options?: { description?: string }) => said.push([message, options?.description].filter(Boolean).join(" | "));
  return { toast: Object.assign(say, { success: say, error: say }) };
});

import { followCommits, usePullReview } from "./pullReview";
import { useReviewComments } from "./reviewComments";

const PULL = { project: "shop", root: "/shop", number: 61, url: "https://github.com/acme/shop/pull/61" };
const KEY = pullNotesKey(PULL.root, PULL.number);

function leave(body: string, at: { line: number; endLine?: number; side?: "new" | "old" }) {
  const store = useReviewComments.getState();
  const id = store.start(KEY, { path: "a.ts", side: "new", code: "", ...at });
  store.type(id, body);
  return id;
}
const saved = (body: string, at: { line: number; endLine?: number; side?: "new" | "old" }) => {
  const id = leave(body, at);
  useReviewComments.getState().save(KEY, id);
  return id;
};
const notes = () => useReviewComments.getState().byProject[KEY] ?? [];

beforeEach(() => {
  said.length = 0;
  api.submit.mockReset();
  api.diffs.mockReset();
  useReviewComments.setState({ byProject: {}, drafts: {} });
  usePullReview.setState({ drafts: {} });
});

describe("submitting a review", () => {
  it("sends the message and the notes, and leaves a box still being typed in", async () => {
    saved("Cap this", { line: 5 });
    saved("Why both?", { line: 7, endLine: 9, side: "old" });
    leave("half a thou", { line: 12 });
    usePullReview.getState().edit(KEY, { body: "Nice", verdict: "approve" });
    expect(await usePullReview.getState().submit(PULL, "approve", "abc")).toBe(true);
    expect(api.submit).toHaveBeenCalledWith("/shop", 61, "approve", "Nice", "abc", [
      { path: "a.ts", line: 5, side: "RIGHT", body: "Cap this" },
      { path: "a.ts", line: 9, startLine: 7, side: "LEFT", body: "Why both?" },
    ]);
    expect(notes().map((n) => n.line)).toEqual([12]);
    expect(Object.values(useReviewComments.getState().drafts)).toEqual(["half a thou"]);
    expect(usePullReview.getState().drafts[KEY]).toBeUndefined();
  });

  it("keeps everything when GitHub refuses it", async () => {
    api.submit.mockRejectedValue("You can't approve your own pull request.");
    saved("Cap this", { line: 5 });
    usePullReview.getState().edit(KEY, { body: "Nice" });
    expect(await usePullReview.getState().submit(PULL, "approve", "abc")).toBe(false);
    expect(notes()).toHaveLength(1);
    expect(usePullReview.getState().drafts[KEY]).toMatchObject({
      body: "Nice",
      sending: false,
      error: "You can't approve your own pull request.",
    });
  });
});

describe("new commits", () => {
  const commits = (head: string): PullChanges => ({ base: "main", head, files: [{ path: "a.ts", status: "modified" }] });

  it("moves notes with their code, and puts one whose code is gone in the message", async () => {
    await followCommits(PULL.root, PULL.number, commits("one"));
    saved("Cap this", { line: 2 });
    saved("Drop it", { line: 3 });
    api.diffs.mockImplementation(async (_root: string, _files: unknown, _mode: string, _base: string, head: string) => ({
      "a.ts": { original: "", modified: head === "one" ? "a()\nb()\nc()" : "// new\na()\nb()\nd()" },
    }));
    await followCommits(PULL.root, PULL.number, commits("two"));
    expect(notes().map((n) => [n.body, n.line])).toEqual([["Cap this", 3]]);
    expect(usePullReview.getState().drafts[KEY]?.body).toBe("`a.ts` line 3: Drop it");
    expect(said).toEqual([
      "New commits came in on #61 | The code under 1 note is gone, so it's now in your review's message.",
    ]);
  });
});
