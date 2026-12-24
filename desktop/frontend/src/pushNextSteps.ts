import { GitDefaultBranch, GitStatus } from "../bridge/commands";
import { BrowserOpenURL } from "../bridge/runtime";
import { fetchBranchCi } from "./branchCi";
import { forgeWords, loadGitHost, prWords, type ForgeWords } from "./gitForge";
import { checksSummary, summarizeChecks } from "./prChecks";
import { useAppStore } from "./store/app";
import { useBranchPr, type BranchPrEntry } from "./store/branchPr";
import { useChecksRequest } from "./store/checksRequest";
import { useGitRequest } from "./store/gitRequest";
import { findLiveToast } from "./notifications/liveToasts";
import { toast } from "./notifications/toast";
import type { ToastAction, ToastOptions } from "./notifications/types";

// Long enough to read the branch and pick a button.
const NEXT_STEPS_MS = 10_000;
const FOOTER_MS = 1000;

/** Where a repository lists its CI runs, from one of its commits' pages. */
export function runsUrl(commitUrl: string): string {
  return commitUrl.replace(/\/-\/commit\/.*$/, "/-/pipelines").replace(/\/commit\/.*$/, "/actions");
}

const projectAt = (root: string) => useAppStore.getState().projects.find((p) => p.root === root)?.name;

// The project's own checks menu, or the web when its footer isn't on screen.
function watchChecks(projectPath: string, url: string): void {
  const { selected, detached, selectProject } = useAppStore.getState();
  const projectName = projectAt(projectPath);
  if (!projectName || (selected !== projectName && detached.has(projectName))) {
    BrowserOpenURL(url);
    return;
  }
  selectProject(projectName);
  const { ask, take } = useChecksRequest.getState();
  ask(projectPath);
  setTimeout(() => {
    if (take(projectPath)) BrowserOpenURL(url);
  }, FOOTER_MS);
}

/** What usually follows a push: its pull request, or making one, and its checks. */
export function nextSteps(
  projectPath: string,
  { pr, commit }: Pick<BranchPrEntry, "pr" | "commit">,
  canCreate: ForgeWords | null,
): ToastAction[] {
  if (pr?.state === "OPEN") {
    const words = prWords(pr);
    const steps = [{ label: `Open ${words.short}`, onClick: () => BrowserOpenURL(pr.url) }];
    if (!checksSummary(pr)) return steps;
    const url = `${pr.url}/${words.checksPath}`;
    return [...steps, { label: "Watch checks", onClick: () => watchChecks(projectPath, url) }];
  }
  const steps: ToastAction[] = [];
  const name = projectAt(projectPath);
  if (canCreate && name) {
    steps.push({
      label: `Create ${canCreate.short}`,
      onClick: () => useGitRequest.getState().ask({ name, path: projectPath, kind: "pr" }),
    });
  }
  if (commit && summarizeChecks(commit.checks)) {
    steps.push({ label: "Watch checks", onClick: () => watchChecks(projectPath, runsUrl(commit.url)) });
  }
  return steps;
}

interface BranchStatus {
  branch: string;
  detached?: boolean;
}

async function currentBranch(projectPath: string): Promise<string> {
  const status = (await GitStatus(projectPath).catch(() => null)) as BranchStatus | null;
  return !status || status.detached ? "" : status.branch;
}

async function canCreateFrom(projectPath: string, branch: string): Promise<ForgeWords | null> {
  const [base, host] = await Promise.all([
    GitDefaultBranch(projectPath).catch(() => "") as Promise<string>,
    loadGitHost(projectPath),
  ]);
  return base && base !== branch && host?.cliFound ? forgeWords(host.kind) : null;
}

/** Says a push landed, then puts what usually comes next on the same toast once
 *  the branch's pull request and checks are looked up, if it's still there. */
export async function announcePush(title: string, projectPath: string, options: ToastOptions = {}): Promise<void> {
  const id = toast.success(title, options);
  const branch = await currentBranch(projectPath);
  if (!branch) return;
  const known = useBranchPr.getState().entries[projectPath];
  let entry: Pick<BranchPrEntry, "pr" | "commit"> | undefined = known?.branch === branch ? known : undefined;
  if (!entry) {
    entry = await fetchBranchCi(projectPath);
    useBranchPr.getState().setEntry(projectPath, { branch, ...entry, checkedAt: Date.now() });
  }
  const canCreate = entry.pr?.state === "OPEN" ? null : await canCreateFrom(projectPath, branch);
  const actions = nextSteps(projectPath, entry, canCreate);
  if (actions.length && findLiveToast(id)) {
    toast.success(title, { ...options, id, actions, duration: NEXT_STEPS_MS });
  }
}
