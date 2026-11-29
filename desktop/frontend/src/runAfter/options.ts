import { providerMeta, statusProvider } from "../agentStatus";
import { summarizeChecks } from "../prChecks";
import { projectAgentRows } from "../sidebarAgents";
import type { BranchPrEntry } from "../store/branchPr";
import type { ActionInfo, PrCheck, ProjectInfo } from "../types";
import { withEmoji } from "../withEmoji";
import type { RunAfterOption } from "./types";

/** A background action run of the project (run_after.rs). */
export interface ActionRun {
  runId: string;
  action: string;
  running: boolean;
  success: boolean;
  error: string;
}

/** The checks CI runs for the branch: its open pull request's, else the last
 *  pushed commit's. */
export function branchChecks(entry: Pick<BranchPrEntry, "pr" | "commit"> | undefined): PrCheck[] | null {
  if (!entry) return null;
  if (entry.pr?.state === "OPEN") return entry.pr.checks ?? null;
  return entry.commit?.checks ?? null;
}

export function ciOption(entry: BranchPrEntry | undefined): RunAfterOption | null {
  const branch = entry?.branch ?? "";
  const summary = summarizeChecks(branchChecks(entry) ?? []);
  if (!branch || !summary) return null;
  const now =
    summary.verdict === "pending"
      ? `${summary.pending} running`
      : summary.verdict === "fail"
        ? `${summary.failed} failed`
        : "passed";
  return {
    on: "ciPassed",
    target: branch,
    label: `CI passes on ${branch}`,
    chip: "after CI",
    now,
    disabled: summary.verdict === "pass",
  };
}

/** "Claude finishes in Fix the login", or "Claude finishes" for a tab that is
 *  only called after its agent. The phone words it the same (remote_run_after.rs). */
export function agentWords(short: string, title: string): { label: string; chip: string } {
  const named = title.trim() && title !== short && !title.startsWith(`${short} `);
  return { label: named ? `${short} finishes in ${title}` : `${short} finishes`, chip: `after ${short}` };
}

export function agentOptions(
  project: Pick<ProjectInfo, "statusEntries">,
  tabTitles: Record<string, string>,
  now: number,
): RunAfterOption[] {
  return projectAgentRows(project, now, tabTitles)
    .filter((row) => row.terminalId && (row.state === "working" || row.state === "needs-you"))
    .map((row) => {
      const short = providerMeta(statusProvider(row.key)).short;
      const title = tabTitles[row.terminalId ?? ""] ?? "";
      return {
        on: "agentFinished" as const,
        target: row.terminalId ?? "",
        ...agentWords(short, title),
        now: row.state === "working" ? "working" : "needs you",
      };
    });
}

/** "🚀 Release": a button's name without the live readings its label adds
 *  ("· v0.7.68 · 20h ago"). */
export function shortName(action: Pick<ActionInfo, "emoji" | "label" | "name">): string {
  const label = (action.label || action.name).split(" · ")[0].trim() || action.name;
  return withEmoji(action.emoji, label);
}

export function actionName(actions: ActionInfo[], name: string): string {
  const found = findAction(actions, name);
  return found ? shortName(found) : name;
}

function findAction(actions: ActionInfo[], name: string): ActionInfo | undefined {
  for (const action of actions) {
    if (action.name === name) return action;
    const child = action.children ? findAction(action.children, name) : undefined;
    if (child) return child;
  }
  return undefined;
}

export function actionOptions(runs: ActionRun[], actions: ActionInfo[], self: string): RunAfterOption[] {
  return runs
    .filter((run) => run.running && run.action !== self)
    .map((run) => {
      const name = actionName(actions, run.action);
      return {
        on: "actionFinished" as const,
        target: run.runId,
        label: `${name} finishes`,
        chip: `after ${name}`,
        now: "running",
      };
    });
}

/** Everything `action` can wait for in `project` right now, CI first. */
export function runAfterOptions(input: {
  project: Pick<ProjectInfo, "statusEntries" | "actions">;
  action: string;
  ci: BranchPrEntry | undefined;
  tabTitles: Record<string, string>;
  runs: ActionRun[];
  now: number;
}): RunAfterOption[] {
  const ci = ciOption(input.ci);
  return [
    ...(ci ? [ci] : []),
    ...agentOptions(input.project, input.tabTitles, input.now),
    ...actionOptions(input.runs, input.project.actions ?? [], input.action),
  ];
}

/** A button whose click runs a command can wait to run: not a group of them,
 *  a popup or a mini app. */
export function canRunAfter(action: ActionInfo): boolean {
  return !!action.cmd && !action.children?.length && action.type !== "app";
}
