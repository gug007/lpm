import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type { SeedChange } from "../seed/types";
import { commitMatches } from "../../historySearch";
import { relativeAgo } from "../../relativeTime";
import { ICON_AFTER } from "../seed/sample/pictures";
import { diff, isPicture } from "./changeText";
import { projectAt, type Project } from "./state";

const CLAUDE = "Claude Opus 5.5 <noreply@anthropic.com>";
const CODEX = "Codex <codex@openai.com>";
const HOUR = 3600;

interface SampleFile {
  path: string;
  status: "A" | "M" | "D";
  before: string[];
  after: string[];
}

const STATUS_LABEL = { A: "added", M: "modified", D: "deleted" } as const;

interface SampleCommit {
  subject: string;
  body?: string;
  author: string;
  coAuthor?: string;
  hoursAgo: number;
  // Indexes into SAMPLES, first parent first; the next sample when unset.
  parents?: number[];
  tag?: string;
  files: SampleFile[];
}

const SAMPLES: SampleCommit[] = [
  {
    subject: "Add billing_plans migration",
    body: "Plans get their own table so prices can change without a deploy.",
    author: "Dana Reyes",
    coAuthor: CLAUDE,
    hoursAgo: 2,
    files: [
      { path: "db/migrate/20261028_create_billing_plans.rb", status: "A", before: [], after: ["class CreateBillingPlans < ActiveRecord::Migration[7.2]", "  def change", "    create_table :billing_plans do |t|", "      t.string :name, null: false", "      t.integer :price_cents, null: false", "      t.timestamps", "    end", "  end", "end"] },
      { path: "db/schema.rb", status: "M", before: ["ActiveRecord::Schema[7.2].define(version: 2026_10_21) do", "  create_table \"accounts\" do |t|"], after: ["ActiveRecord::Schema[7.2].define(version: 2026_10_28) do", "  create_table \"billing_plans\" do |t|", "    t.string \"name\", null: false", "    t.integer \"price_cents\", null: false", "  end", "", "  create_table \"accounts\" do |t|"] },
    ],
  },
  {
    subject: "Wire the Stripe webhook handler",
    author: "Dana Reyes",
    coAuthor: CLAUDE,
    hoursAgo: 3,
    files: [
      { path: "app/webhooks/stripe.ts", status: "M", before: ["export async function handle(event: Stripe.Event) {", "  return null;", "}"], after: ["export async function handle(event: Stripe.Event) {", "  if (event.type === \"invoice.paid\") {", "    await markPaid(event.data.object.id);", "  }", "  return null;", "}"] },
    ],
  },
  {
    subject: "Add the plan picker UI",
    author: "Sam Okafor",
    hoursAgo: 26,
    files: [
      { path: "src/billing/PlanPicker.tsx", status: "A", before: [], after: ["export function PlanPicker({ plans }: { plans: Plan[] }) {", "  return <ul>{plans.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;", "}"] },
      { path: "src/billing/index.ts", status: "M", before: ["export * from \"./usage\";"], after: ["export * from \"./usage\";", "export * from \"./PlanPicker\";"] },
      { path: "public/plan-picker.png", status: "A", before: [], after: [ICON_AFTER] },
    ],
  },
  {
    subject: "Merge pull request #142 from priya/fix-login-redirect",
    author: "Sam Okafor",
    hoursAgo: 50,
    parents: [5, 4],
    files: [
      { path: "src/auth/redirect.ts", status: "M", before: ["  return \"/\";"], after: ["  return next && next.startsWith(\"/\") ? next : \"/\";"] },
    ],
  },
  {
    subject: "Keep the login redirect on this site",
    author: "Priya Nair",
    coAuthor: CODEX,
    hoursAgo: 52,
    parents: [5],
    files: [
      { path: "src/auth/redirect.ts", status: "M", before: ["  return \"/\";"], after: ["  return next && next.startsWith(\"/\") ? next : \"/\";"] },
      { path: "src/auth/redirect.test.ts", status: "A", before: [], after: ["it(\"refuses another site\", () => {", "  expect(redirectTo(\"https://evil.dev\")).toBe(\"/\");", "});"] },
    ],
  },
  {
    subject: "Bump next to 16.3.0",
    author: "Priya Nair",
    hoursAgo: 75,
    files: [
      { path: "package.json", status: "M", before: ["    \"next\": \"16.2.4\","], after: ["    \"next\": \"16.3.0\","] },
    ],
  },
  {
    subject: "Remove the old pricing page",
    author: "Dana Reyes",
    hoursAgo: 120,
    tag: "v2.3.0",
    files: [
      { path: "src/pages/pricing-old.tsx", status: "D", before: ["export default function OldPricing() {", "  return null;", "}"], after: [] },
    ],
  },
  {
    subject: "Show usage on the account page",
    author: "Sam Okafor",
    coAuthor: CLAUDE,
    hoursAgo: 170,
    files: [
      { path: "src/account/Usage.tsx", status: "A", before: [], after: ["export function Usage({ used, limit }: UsageProps) {", "  return <Meter value={used / limit} />;", "}"] },
    ],
  },
];

function hashOf(project: string, i: number): string {
  let h = 2166136261;
  for (const ch of `${project}:${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (h.toString(16).padStart(8, "0") + "c0ffee1234567890abcdef1234567890").slice(0, 40);
}

function sampleParents(i: number): number[] {
  return SAMPLES[i].parents ?? (i + 1 < SAMPLES.length ? [i + 1] : []);
}

function sampleRefs(p: Project, i: number, ahead: number): string[] {
  const branch = p.git.branch || "main";
  const refs: string[] = [];
  if (i === 0) refs.push(branch);
  if (p.git.upstream && i === Math.min(ahead, SAMPLES.length - 1)) refs.push(`origin/${branch}`);
  if (SAMPLES[i].tag) refs.push(SAMPLES[i].tag!);
  return refs;
}

function commitsOf(p: Project) {
  const now = Math.floor(Date.now() / 1000);
  const ahead = Math.min(p.git.ahead, SAMPLES.length);
  return SAMPLES.map((c, i) => {
    const hash = hashOf(p.name, i);
    const parentHashes = sampleParents(i).map((n) => hashOf(p.name, n));
    return {
      hash,
      short: hash.slice(0, 7),
      subject: c.subject,
      body: c.body ?? "",
      author: c.author,
      email: `${c.author.split(" ")[0].toLowerCase()}@example.com`,
      time: now - c.hoursAgo * HOUR,
      parents: parentHashes.length,
      parentHashes,
      refs: sampleRefs(p, i, ahead),
      coAuthors: c.coAuthor ? [c.coAuthor] : [],
      unpushed: i < ahead,
    };
  });
}

function sampleFor(cwd: unknown, hash: unknown): SampleCommit | undefined {
  const p = projectAt(String(cwd));
  return p && SAMPLES.find((_, i) => hashOf(p.name, i) === hash);
}

export type Sides = Pick<SeedChange, "original" | "modified">;

const sidesOf = ({ before, after }: Pick<SampleFile, "before" | "after">): Sides => ({
  original: before.join("\n"),
  modified: after.join("\n"),
});

const isPictureFile = (f: SampleFile) => isPicture(f.before[0]) || isPicture(f.after[0]);

function patch(f: SampleFile): string {
  const from = f.status === "A" ? "/dev/null" : `a/${f.path}`;
  const to = f.status === "D" ? "/dev/null" : `b/${f.path}`;
  if (isPictureFile(f)) return `Binary files ${from} and ${to} differ`;
  const lines = [
    ...f.before.filter((l) => !f.after.includes(l)).map((l) => `-${l}`),
    ...f.after.map((l) => (f.before.includes(l) ? ` ${l}` : `+${l}`)),
  ];
  return [
    `diff --git a/${f.path} b/${f.path}`,
    `--- ${from}`,
    `+++ ${to}`,
    `@@ -1,${f.before.length} +1,${f.after.length} @@`,
    ...lines,
  ].join("\n");
}

// The sample commits the checked-out branch made itself: every one ahead of
// main on a branch of its own (at least two, so a review has something to
// show), the unpushed ones on main.
function branchSamples(p: Project): { samples: SampleCommit[]; onDefault: boolean } {
  const onDefault = (p.git.branch || "main") === "main";
  const ahead = Math.min(p.git.ahead, SAMPLES.length);
  return { samples: SAMPLES.slice(0, onDefault ? ahead : Math.max(2, ahead)), onDefault };
}

// Each file the branch touched: as it was before the branch's first change to
// it, and as its last change left it.
function branchFiles(p: Project): Map<string, { status: SampleFile["status"]; before: string[]; after: string[] }> {
  const files = new Map<string, { status: SampleFile["status"]; before: string[]; after: string[] }>();
  for (const commit of [...branchSamples(p).samples].reverse()) {
    for (const f of commit.files) {
      const seen = files.get(f.path);
      files.set(f.path, { status: seen?.status === "A" ? "A" : f.status, before: seen?.before ?? f.before, after: f.after });
    }
  }
  return files;
}

/** Both sides of a file the branch changed. */
export function branchChange(cwd: unknown, path: string): Sides | undefined {
  const p = projectAt(String(cwd));
  const file = p && branchFiles(p).get(path);
  return file && sidesOf(file);
}

/** Both sides of a file one commit changed. */
export function commitChange(cwd: unknown, hash: unknown, path: string): Sides | undefined {
  const file = sampleFor(cwd, hash)?.files.find((f) => f.path === path);
  return file && sidesOf(file);
}

export function branchFileDiffs(cwd: unknown, paths: string[]) {
  return Object.fromEntries(paths.map((path) => [path, diff(branchChange(cwd, path))]));
}

// What the sample's pushed commits did on CI, newest first.
const SAMPLE_CI = ["pass", "pass", "fail", "pass", "pass"] as const;

export const historyCommands: CommandMap = {
  recent_commit_checks: ({ cwd }) => {
    const p = projectAt(String(cwd));
    if (!p?.git.upstream) return [];
    const pushed = commitsOf(p).filter((c) => !c.unpushed);
    return SAMPLE_CI.flatMap((state, i) => (pushed[i] ? [{ sha: pushed[i].hash, state }] : []));
  },
  git_history: ({ cwd, skip, limit }) => {
    const p = projectAt(String(cwd));
    if (!p) return { commits: [], hasMore: false };
    const from = Number(skip) || 0;
    const page = commitsOf(p).slice(from, from + (Number(limit) || 100));
    return { commits: page, hasMore: false };
  },
  git_history_search: ({ cwd, query }) => {
    const p = projectAt(String(cwd));
    if (!p) return { commits: [], hasMore: false };
    const typed = String(query);
    const named = (c: SampleCommit) => c.files.some((f) => f.path.toLowerCase().includes(typed.trim().toLowerCase()));
    return { commits: commitsOf(p).filter((c, i) => commitMatches(c, typed) || named(SAMPLES[i])), hasMore: false };
  },
  git_log_branch: ({ cwd, base }) => {
    const p = projectAt(String(cwd));
    if (!p || p.git.branch === String(base)) return [];
    return commitsOf(p)
      .slice(0, 3)
      .map(({ short, subject, time }) => ({ hash: short, subject, date: relativeAgo(time) }));
  },
  git_undo_commit: ({ cwd, hash }) => {
    const p = projectAt(String(cwd));
    const top = p ? commitsOf(p)[0] : undefined;
    if (!p || !top || top.hash !== hash || !top.unpushed) throw new Error("The branch has moved since. Reload and try again.");
    p.git.ahead -= 1;
    emitEvent("git-changed", { path: p.root, files: null });
    const message = top.body ? `${top.subject}\n\n${top.body}` : top.subject;
    return { hash: top.hash, message, files: sampleFor(cwd, hash)?.files.length ?? 1 };
  },
  git_redo_commit: ({ cwd }) => {
    const p = projectAt(String(cwd));
    if (p) {
      p.git.ahead += 1;
      emitEvent("git-changed", { path: p.root, files: null });
    }
    return null;
  },
  git_branch_base: ({ cwd }) => {
    const p = projectAt(String(cwd));
    if (!p) return null;
    const { samples, onDefault } = branchSamples(p);
    if (onDefault && samples.length === 0) return null;
    return {
      rev: hashOf(p.name, samples.length),
      name: onDefault ? `origin/${p.git.branch || "main"}` : "main",
      range: onDefault ? "unpushed" : "since",
      commits: samples.length,
    };
  },
  git_changed_files_ref: ({ cwd }) => {
    const p = projectAt(String(cwd));
    return p ? [...branchFiles(p)].map(([path, f]) => ({ path, status: STATUS_LABEL[f.status], staged: false })) : [];
  },
  git_diff_branch: ({ cwd }) => {
    const p = projectAt(String(cwd));
    return p ? [...branchFiles(p)].map(([path, f]) => patch({ path, ...f })).join("\n") : "";
  },
  git_file_diff_ref: ({ cwd, path }) => branchFileDiffs(cwd, [String(path)])[String(path)],
  git_commit_files: ({ cwd, hash }) =>
    (sampleFor(cwd, hash)?.files ?? []).map((f) => ({
      path: f.path,
      oldPath: null,
      status: STATUS_LABEL[f.status],
      added: isPictureFile(f) ? null : f.after.filter((l) => !f.before.includes(l)).length,
      removed: isPictureFile(f) ? null : f.before.filter((l) => !f.after.includes(l)).length,
    })),
  git_commit_file_patch: ({ cwd, hash, path }) => {
    const file = sampleFor(cwd, hash)?.files.find((f) => f.path === path);
    return file ? patch(file) : "";
  },
};
