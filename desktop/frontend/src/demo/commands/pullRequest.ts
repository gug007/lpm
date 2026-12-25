import type { CommandMap } from "../backend";
import type { SeedPullRequest } from "../seed/types";
import { emitEvent } from "../ipc";
import { slugify } from "../../slugify";
import { projectAt, type Project } from "./state";
import type { BranchPull } from "../../branchWeb";
import type { BranchUpdate } from "../../prBranchUpdate";
import {
  PR_MERGE_WATCH_EVENT,
  type CheckFailedLog,
  type PrMergeMethod,
  type PrMergeWatch,
  type PullRequestInfo,
  type PullRequestMergeInfo,
  type ReviewThread,
  type ReviewThreads,
  type UsualCheckTime,
} from "../../types";

// A seeded pull request as the footer has seen it: its checks pass a while
// after the first lookup, and a wait to merge merges it then.
interface Live {
  branch: string;
  since: number;
  merged: boolean;
  threads: ReviewThread[];
  watch: PrMergeWatch | null;
  timer?: ReturnType<typeof setTimeout>;
}

const live = new Map<string, Live>();

function find(cwd: unknown): { pr: SeedPullRequest; branch: string; state: Live } | null {
  const p = projectAt(String(cwd));
  if (!p?.git.pr) return null;
  let state = live.get(p.root);
  if (!state) {
    state = { branch: p.git.branch, since: Date.now(), merged: false, watch: null, threads: structuredClone(p.git.pr.threads ?? []) };
    live.set(p.root, state);
  }
  if (state.branch !== p.git.branch) return null;
  return { pr: p.git.pr, branch: p.git.branch, state };
}

const msLeft = (pr: SeedPullRequest, state: Live) => Math.max(0, state.since + pr.passAfterMs - Date.now());

function info(pr: SeedPullRequest, state: Live): PullRequestInfo {
  const passed = msLeft(pr, state) === 0;
  return {
    number: pr.number,
    url: pr.url,
    title: pr.title,
    isDraft: false,
    state: state.merged ? "MERGED" : "OPEN",
    headMerged: state.merged,
    checks: pr.checks.map(({ name, workflow, state: check, secs = 0 }) => {
      const started = state.since - secs * 1000;
      const finished = check === "pass" ? state.since : passed ? state.since + pr.passAfterMs : null;
      return {
        name,
        workflow,
        url: `${pr.url}/checks`,
        state: passed ? "pass" : check,
        startedAt: new Date(started).toISOString(),
        ...(finished ? { completedAt: new Date(finished).toISOString() } : {}),
      };
    }),
    review: pr.review,
  };
}

/** The pull request of the branch checked out at `cwd`, as the footer has it. */
export function branchPull(cwd: string): PullRequestInfo | null {
  const found = find(cwd);
  return found ? info(found.pr, found.state) : null;
}

/** The pull request open at `cwd`, and how long until its checks pass. */
export function openPull(cwd: string): { number: number; branch: string; msLeft: number } | null {
  const found = find(cwd);
  if (!found || found.state.merged) return null;
  return { number: found.pr.number, branch: found.branch, msLeft: msLeft(found.pr, found.state) };
}

function settle(path: string, state: Live, next: PrMergeWatch["state"]) {
  if (!state.watch) return;
  clearTimeout(state.timer);
  emitEvent(PR_MERGE_WATCH_EVENT, { ...state.watch, path, state: next });
  state.watch = null;
}

// What the sample's AI calls a branch, then the pull request it becomes: "lpm/Add
// retries" and "update-billing-api" read as "Add retries" and "Update billing api".
const branchName = (p: Project) => {
  const file = p.git.changes[0]?.path.split("/").pop() ?? "files";
  return `update-${slugify(file.replace(/\.[^.]+$/, ""))}`;
};
const prTitle = (p: Project) => {
  const words = p.git.branch.replace(/^.*\//, "").replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// The first number the sample's repositories haven't used.
let nextNumber = 43;

// How long the sample's checks usually take, whichever project they're in.
const USUAL_SECS = { lint: 20, test: 180, build: 120 };

export const pullRequestCommands: CommandMap = {
  usual_check_times: () =>
    Object.entries(USUAL_SECS).map(([name, seconds]): UsualCheckTime => ({ workflow: "CI", name, seconds })),
  generate_branch_name: ({ cwd }) => {
    const p = projectAt(String(cwd));
    return p ? branchName(p) : "";
  },
  generate_pr_title: ({ cwd }) => {
    const p = projectAt(String(cwd));
    return p ? prTitle(p) : "";
  },
  generate_pr_description: ({ cwd }) => {
    const p = projectAt(String(cwd));
    return p ? `${prTitle(p)}.` : "";
  },
  create_pull_request: ({ cwd, title, base }) => {
    const p = projectAt(String(cwd));
    if (!p) throw new Error("No repository here.");
    const number = nextNumber++;
    const url = `https://github.com/acme/${p.parentName ?? p.name}/pull/${number}`;
    p.git.pr = {
      number,
      title: String(title),
      url,
      base: String(base || "main"),
      checks: [
        { name: "build", workflow: "CI", state: "pending" },
        { name: "test", workflow: "CI", state: "pending" },
      ],
      passAfterMs: 45_000,
    };
    live.delete(p.root);
    emitEvent("git-changed", { path: p.root, files: null });
    return url;
  },
  branch_pull_request: ({ cwd }) => branchPull(String(cwd)),
  branch_pulls: ({ cwd }): BranchPull[] => {
    const found = find(cwd);
    if (!found) return [];
    const { pr, branch, state } = found;
    const { number, url, title, isDraft, state: prState } = info(pr, state);
    return [{ branch, number, url, title, isDraft, state: prState, others: [] }];
  },
  pull_request_merge_offer: ({ cwd }): PullRequestMergeInfo | null => {
    const found = find(cwd);
    if (!found || found.state.merged) return null;
    const { pr, branch, state } = found;
    return {
      ...info(pr, state),
      merge: {
        mergeable: "MERGEABLE",
        state: msLeft(pr, state) === 0 ? "CLEAN" : "BLOCKED",
        review: pr.review?.state === "approved" ? "APPROVED" : "",
        head: branch,
        base: pr.base,
        methods: ["squash", "merge", "rebase"],
        deletesBranch: false,
      },
    };
  },
  merge_pull_request: ({ cwd }) => {
    const found = find(cwd);
    if (found) found.state.merged = true;
    return false;
  },
  update_pull_request_branch: ({ cwd }): BranchUpdate => {
    const found = find(cwd);
    if (found) found.state.since = Date.now();
    return { upToDate: !found, pulled: found ? "here" : null };
  },
  merge_pull_request_when_ready: ({ cwd, number, title, method, deleteBranch, bypass }) => {
    const found = find(cwd);
    if (!found) return null;
    const path = String(cwd);
    const { pr, state } = found;
    state.watch = {
      path,
      number: Number(number),
      title: String(title),
      method: method as PrMergeMethod,
      deleteBranch: Boolean(deleteBranch),
      bypass: Boolean(bypass),
      state: "waiting",
      deletedBranch: false,
    };
    emitEvent(PR_MERGE_WATCH_EVENT, state.watch);
    clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      state.merged = true;
      settle(path, state, "merged");
    }, msLeft(pr, state) + 1500);
    return null;
  },
  cancel_pull_request_merge: ({ cwd }) => {
    const found = find(cwd);
    if (found) settle(String(cwd), found.state, "cancelled");
    return null;
  },
  pull_request_merge_watch: ({ cwd }) => find(cwd)?.state.watch ?? null,
  check_failed_log: (): CheckFailedLog => ({ step: "Run npm test", lines: FAILED_TEST, more: true }),
  pull_request_threads: ({ cwd }): ReviewThreads => {
    const found = find(cwd);
    if (!found) return { threads: [], prompt: "" };
    const { threads } = found.state;
    return { threads, prompt: threadsPrompt(found.pr, threads) };
  },
  reply_to_review_thread: ({ cwd, thread, body }) => {
    const open = find(cwd)?.state.threads.find((t) => t.id === thread);
    open?.comments.push({ author: "you", body: String(body).trim(), createdAt: new Date().toISOString() });
    return null;
  },
  resolve_review_thread: ({ cwd, thread }) => {
    const state = find(cwd)?.state;
    if (state) state.threads = state.threads.filter((t) => t.id !== thread);
    return null;
  },
};

// As the Mac writes it (review_threads.rs).
function threadsPrompt(pr: SeedPullRequest, threads: ReviewThread[]): string {
  if (threads.length === 0) return "";
  const noun = threads.length === 1 ? "review comment is" : "review comments are";
  const lines = [
    `${threads.length} ${noun} still open on pull request #${pr.number} (${pr.url}). Make the changes they ask for, or tell me why one shouldn't be made. Leave replying and resolving to me.`,
  ];
  threads.forEach((t, i) => {
    lines.push("", `${i + 1}. ${t.line ? `${t.path}:${t.line}` : t.path}${t.outdated ? " (outdated)" : ""}`);
    for (const c of t.comments) lines.push(`   ${c.author}: ${c.body.replace(/\n/g, "\n   ")}`);
  });
  return lines.join("\n");
}

const FAILED_TEST = [
  "> saas-app@1.4.0 test",
  "> vitest run",
  "",
  " RUN  v3.2.4 /home/runner/work/saas-app/saas-app",
  "",
  " ✓ src/billing/plans.test.ts (12 tests) 31ms",
  " ✓ src/auth/session.test.ts (9 tests) 44ms",
  " ❯ src/export/csv.test.ts (6 tests | 1 failed) 52ms",
  "   ✕ quotes names that contain commas 9ms",
  "",
  "FAIL  src/export/csv.test.ts > quotes names that contain commas",
  "AssertionError: expected 'Acme, Inc,42' to be '\"Acme, Inc\",42'",
  "",
  "- Expected",
  "+ Received",
  "",
  "- \"Acme, Inc\",42",
  "+ Acme, Inc,42",
  "",
  " ❯ src/export/csv.test.ts:14:23",
  "",
  " Test Files  1 failed | 2 passed (3)",
  "      Tests  1 failed | 26 passed (27)",
  "Error: Process completed with exit code 1.",
];
