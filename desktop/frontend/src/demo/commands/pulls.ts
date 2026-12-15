import { summarizeChecks } from "../../prChecks";
import { dirname, joinPath } from "../../path";
import type { ProjectPull, ProjectPulls } from "../../pulls";
import type { CommandMap } from "../backend";
import type { SeedOpenPull } from "../seed/types";
import { giveSlot } from "./copyPorts";
import { atHead, copyOf } from "./copies";
import { branchPull } from "./pullRequest";
import { addProject, freeName, project, projectAt, projects, type Project } from "./state";

const CHECKOUT_MS = 1400;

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
  const { ageMs, isDraft = false, fromFork = false, reviewRequested = false, mine = false, ...rest } = seed;
  return {
    ...rest,
    isDraft,
    fromFork,
    reviewRequested,
    mine,
    checks: checks ?? seed.checks,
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

async function checkOut({ name: source, number }: Record<string, unknown>): Promise<string> {
  const src = project(String(source));
  const pull = src?.git.pulls?.find((p) => p.number === Number(number));
  if (!src || !pull) throw new Error(`There's no pull request #${number} in this repository`);
  await new Promise((done) => setTimeout(done, CHECKOUT_MS));
  const name = freeName(`${src.parentName ?? src.name}-pr${pull.number}`);
  const copy = copyOf(src, name, joinPath(dirname(src.root), name));
  const { branch, title, isDraft } = pull;
  copy.about = `${title} ${urlOf(pull.number)}`;
  copy.worktree = true;
  copy.worktreeBranch = branch;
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
      : { number: pull.number, title, url: urlOf(pull.number), base: "main", checks: [], passAfterMs: 0 },
  };
  giveSlot(copy);
  addProject(copy);
  return name;
}

export const pullsCommands: CommandMap = {
  project_pull_requests: list,
  check_out_pull_request: checkOut,
  start_check_out_pull_request: checkOut,
};
