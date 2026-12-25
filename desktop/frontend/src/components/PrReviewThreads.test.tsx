// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PullRequestInfo, PullRequestMergeInfo, ReviewThreads } from "../types";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  ask: vi.fn(),
  error: vi.fn(),
  offer: vi.fn(),
  watch: vi.fn(),
  threads: vi.fn(),
  reply: vi.fn(),
  resolve: vi.fn(),
  viewer: vi.fn(),
  prefix: vi.fn(async () => ""),
}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => mocks.open(url) }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  LocatePath: () => Promise.resolve({ kind: "file", path: "", rel: "", leadsOut: false }),
  PullRequestMergeOffer: mocks.offer,
  PullRequestMergeWatch: mocks.watch,
  PullRequestThreads: mocks.threads,
  GitShowPrefix: mocks.prefix,
  ReplyToReviewThread: mocks.reply,
  ResolveReviewThread: mocks.resolve,
}));
vi.mock("../ciFix", () => ({ startFix: mocks.ask }));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: mocks.error } }));
vi.mock("../store/fileViewer", () => ({ openFileViewer: mocks.viewer }));

import { BranchPrLink } from "./BranchPrLink";

const PR: PullRequestInfo = {
  number: 42,
  url: "https://github.com/o/r/pull/42",
  state: "OPEN",
  title: "Add a trial",
  isDraft: false,
};

const OFFER = (extra: Partial<PullRequestMergeInfo> = {}): PullRequestMergeInfo => ({
  ...PR,
  checks: [{ name: "test", workflow: "CI", state: "pass", url: "" }],
  merge: {
    mergeable: "MERGEABLE",
    state: "CLEAN",
    review: "APPROVED",
    head: "9e7d031",
    base: "main",
    methods: ["squash"],
    deletesBranch: false,
  },
  ...extra,
});

const THREADS: ReviewThreads = {
  threads: [
    {
      id: "T1",
      path: "src/lib/billing.ts",
      line: 15,
      outdated: false,
      url: "u1",
      comments: [
        { author: "maria", body: "Throw on an unknown plan instead?", createdAt: "2026-04-14T09:12:00Z" },
        { author: "dev", body: "Good catch", createdAt: "2026-04-14T09:30:00Z" },
      ],
    },
    {
      id: "T2",
      path: "src/lib/billing.ts",
      line: 19,
      outdated: true,
      url: "u2",
      comments: [{ author: "sam", body: "Take the days from the plan.", createdAt: "2026-04-14T09:20:00Z" }],
    },
  ],
  prompt: "2 review comments are still open on pull request #42",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of Object.values(mocks)) mock.mockReset();
  localStorage.clear();
});

const buttonByText = (text: string, from: ParentNode = document) =>
  [...from.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const text = () => document.body.textContent ?? "";
const thread = (author: string) =>
  [...document.querySelectorAll("li")].find((li) => li.textContent?.startsWith(author))!;

async function openCard(threads: ReviewThreads | Error, offer = OFFER()) {
  mocks.offer.mockResolvedValue(offer);
  mocks.watch.mockResolvedValue(null);
  if (threads instanceof Error) mocks.threads.mockRejectedValue(threads);
  else mocks.threads.mockResolvedValue(threads);
  act(() => root.render(<BranchPrLink pr={PR} branch="feat/trial" projectName="saas" projectPath="/p" />));
  await act(async () => container.querySelector("button")!.click());
}

describe("the PR card's review comments", () => {
  it("lists each open comment with where it sits and its replies", async () => {
    await openCard(THREADS);
    expect(mocks.threads).toHaveBeenCalledWith("/p", 42);
    expect(text()).toContain("2 comments to answer");
    expect(thread("maria").textContent).toContain("src/lib/billing.ts:15");
    expect(thread("maria").textContent).toContain("Good catch");
    expect(thread("sam").textContent).toContain("On lines that have changed since");
    await act(async () => buttonByText("src/lib/billing.ts:15")!.click());
    expect(mocks.viewer).toHaveBeenCalledWith(expect.objectContaining({ absPath: "/p/src/lib/billing.ts", line: 15 }));
  });

  it("opens the file of a project that sits in a subfolder of its repository", async () => {
    mocks.prefix.mockResolvedValueOnce("p/");
    await openCard(THREADS);
    await act(async () => buttonByText("src/lib/billing.ts:15")!.click());
    expect(mocks.viewer).toHaveBeenLastCalledWith(expect.objectContaining({ absPath: "/src/lib/billing.ts" }));
  });

  it("replies on GitHub and reads the thread again", async () => {
    mocks.reply.mockResolvedValue(undefined);
    await openCard(THREADS);
    act(() => buttonByText("Reply", thread("sam"))!.click());
    const box = thread("sam").querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "Done in 3f2a1c");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => buttonByText("Reply", thread("sam"))!.click());
    expect(mocks.reply).toHaveBeenCalledWith("/p", 42, "T2", "Done in 3f2a1c");
    expect(mocks.threads).toHaveBeenCalledTimes(2);
    expect(thread("sam").querySelector("textarea")).toBeNull();
  });

  it("resolves a comment and takes it off the card", async () => {
    mocks.resolve.mockResolvedValue(undefined);
    await openCard(THREADS);
    mocks.threads.mockReturnValue(new Promise(() => {}));
    await act(async () => buttonByText("Resolve", thread("maria"))!.click());
    expect(mocks.resolve).toHaveBeenCalledWith("/p", 42, "T1");
    expect(text()).toContain("1 comment to answer");
    expect(text()).not.toContain("Throw on an unknown plan");
  });

  it("hands the open comments to the agent picked, with the failing checks", async () => {
    await openCard(THREADS, OFFER({ fixPrompt: "Checks fail" }));
    const fix = buttonByText("Fix with Claude")!;
    expect(fix.title).toBe("Opens a new tab with the failing checks and the open review comments");
    act(() => fix.click());
    expect(mocks.ask).toHaveBeenCalledWith(
      "saas",
      expect.objectContaining({ agent: "claude" }),
      `Checks fail\n\n${THREADS.prompt}`,
    );
  });

  it("opens a cut comment or reply in place, and leaves short ones as they are", async () => {
    // Happy DOM lays nothing out: a clamped text this long is taller than its box.
    const height = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return /line-clamp/.test(this.className) && (this.textContent?.length ?? 0) > 100 ? 90 : 0;
    });
    const long = `Falling back to starter hides a typo. ${"It lands on the cheapest plan. ".repeat(5)}`;
    const [maria, sam] = THREADS.threads;
    const reply = { author: "dev", body: `I see. ${long}`, createdAt: "2026-04-14T09:30:00Z" };
    await openCard({ ...THREADS, threads: [{ ...maria, comments: [{ ...maria.comments[0], body: long }, reply] }, sam] });

    expect(buttonByText("Show more", thread("sam"))).toBeUndefined();
    const more = [...thread("maria").querySelectorAll("button")].filter((b) => b.textContent === "Show more");
    expect(more.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Show more of maria's comment",
      "Show more of dev's comment",
    ]);
    act(() => more[0].click());
    expect(more[0].textContent).toBe("Show less");
    expect(more[0].getAttribute("aria-expanded")).toBe("true");
    expect(more[0].previousElementSibling!.className).not.toContain("line-clamp");
    expect(more[1].textContent).toBe("Show more");
    act(() => more[0].click());
    expect(more[0].textContent).toBe("Show more");
    expect(more[0].previousElementSibling!.className).toContain("line-clamp-4");
    height.mockRestore();
  });

  it("shows nothing when none are open or the host can't say", async () => {
    await openCard(new Error("gh: not found"));
    expect(text()).not.toContain("to answer");
    expect(buttonByText("Fix with Claude")).toBeUndefined();
  });
});
