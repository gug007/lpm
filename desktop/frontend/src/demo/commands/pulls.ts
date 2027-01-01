import { summarizeChecks } from "../../prChecks";
import { dirname, joinPath } from "../../path";
import type { ProjectPull, ProjectPulls, PullAbout, PullChanges } from "../../pulls";
import type { CommandMap } from "../backend";
import type { SeedOpenPull } from "../seed/types";
import { diff, lineCounts } from "./changeText";
import { giveSlot } from "./copyPorts";
import { atHead, copyOf } from "./copies";
import { branchPull } from "./pullRequest";
import { addProject, freeName, project, projectAt, projects, type Project } from "./state";

const CHECKOUT_MS = 1400;
const REVIEW_MS = 700;

const urlOf = (number: number) => `https://github.com/acme/saas-app/pull/${number}`;

/** The project and its copies, the one asked about first. */
function family(of: Project): Project[] {
  const original = of.parentName ?? of.name;
  const rest = [...projects.values()].filter(
    (p) => p !== of && (p.name === original || p.parentName === original),
  );
  return [of, ...rest];
}

// The branch's own pull request goes by the footer, where its checks pass and
// it can be merged; null once it is.
function asListed(seed: SeedOpenPull, all: Project[]): ProjectPull | null {
  const holder = all.find((p) => p.git.branch === seed.branch);
  const live = holder && branchPull(holder.root);
  if (live?.number === seed.number && live.state === "MERGED") return null;
  const checks = live?.number === seed.number ? summarizeChecks(live.checks ?? []) : null;
  const { ageMs, isDraft = false, fromFork = false, reviewRequested = false, mine = false, files, ...rest } = seed;
  const counts = files.map(lineCounts);
  return {
    ...rest,
    isDraft,
    fromFork,
    reviewRequested,
    mine,
    checks: checks ?? seed.checks,
    changedFiles: files.length,
    additions: counts.reduce((n, c) => n + c.added, 0),
    deletions: counts.reduce((n, c) => n + c.removed, 0),
    url: urlOf(seed.number),
    createdAt: Math.floor((Date.now() - ageMs) / 1000),
    checkedOutIn: holder?.name ?? null,
  };
}

function list({ cwd }: Record<string, unknown>): ProjectPulls {
  const here = projectAt(String(cwd));
  const all = here ? family(here) : [];
  const pulls = (here?.git.pulls ?? []).map((p) => asListed(p, all)).filter((p) => p !== null);
  return { problem: null, pulls, total: pulls.length, canCheckOut: true };
}

function pullOf(from: Project | undefined, number: unknown): SeedOpenPull {
  const pull = from?.git.pulls?.find((p) => p.number === Number(number));
  if (!pull) throw new Error(`There's no pull request #${number} in this repository`);
  return pull;
}

function changes({ cwd, number }: Record<string, unknown>): PullChanges {
  const { files, mine = false } = pullOf(projectAt(String(cwd)), number);
  return { base: "main", head: `pull-${number}`, files: files.map(({ path, status }) => ({ path, status })), mine };
}

function about({ cwd, number }: Record<string, unknown>): PullAbout {
  const { author, ageMs, branch, stack, body = "" } = pullOf(projectAt(String(cwd)), number);
  return { author, createdAt: Math.floor((Date.now() - ageMs) / 1000), head: branch, base: stack?.base ?? "main", body };
}

async function submitReview({ cwd, number }: Record<string, unknown>): Promise<void> {
  const pull = pullOf(projectAt(String(cwd)), number);
  await new Promise((done) => setTimeout(done, REVIEW_MS));
  pull.reviewRequested = false;
}

/** Both sides of a file the pull request changes. */
export function pullChange(cwd: unknown, head: string, path: string) {
  const { files } = pullOf(projectAt(String(cwd)), head.replace("pull-", ""));
  return files.find((f) => f.path === path);
}

/** Both sides of each file, for the `head` that `changes` named. */
export function pullFileDiffs(cwd: unknown, head: string) {
  const { files } = pullOf(projectAt(String(cwd)), head.replace("pull-", ""));
  return Object.fromEntries(files.map((f) => [f.path, diff(f)]));
}

async function copyOnto({ name: source, number }: Record<string, unknown>, worktree: boolean): Promise<string> {
  const src = project(String(source));
  if (!src) throw new Error(`project "${source}" not found`);
  const pull = pullOf(src, number);
  await new Promise((done) => setTimeout(done, CHECKOUT_MS));
  const name = freeName(`${src.parentName ?? src.name}-pr${pull.number}`);
  const copy = copyOf(src, name, joinPath(dirname(src.root), name));
  const { branch, title, isDraft } = pull;
  copy.about = `${title} ${urlOf(pull.number)}`;
  copy.worktree = worktree;
  copy.worktreeBranch = worktree ? branch : undefined;
  atHead(copy);
  copy.git = {
    ...copy.git,
    branch,
    ahead: 0,
    behind: 0,
    issue: undefined,
    branches: [{ name: branch, ageMs: pull.ageMs }, ...copy.git.branches],
    pr: isDraft
      ? undefined
      : { number: pull.number, title, url: urlOf(pull.number), base: pull.stack?.base ?? "main", checks: [], passAfterMs: 0 },
  };
  giveSlot(copy);
  addProject(copy);
  return name;
}

const checkOut = (args: Record<string, unknown>) => copyOnto(args, true);
const duplicateOnto = (args: Record<string, unknown>) => copyOnto(args, false);

export const pullsCommands: CommandMap = {
  project_pull_requests: list,
  pull_request_about: about,
  pull_request_changes: changes,
  submit_pull_request_review: submitReview,
  duplicate_onto_pull_request: duplicateOnto,
  start_duplicate_onto_pull_request: duplicateOnto,
  check_out_pull_request: checkOut,
  start_check_out_pull_request: checkOut,
};
