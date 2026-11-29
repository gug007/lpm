import { BackgroundActionRuns, GitStatus, RunAfterArm, RunAfterUpdate } from "../../bridge/commands";
import { fetchBranchCi } from "../branchCi";
import { onStatusEntriesChange } from "../projectStatusEntries";
import { useAppStore } from "../store/app";
import { useBranchPr } from "../store/branchPr";
import { takeRunAfter, useRunAfter, watchRunAfter } from "../store/runAfter";
import { useTerminalTitles } from "../store/terminalTitles";
import { announceFailed, announceStarted } from "./announce";
import { ciSeen, readCi } from "./ci";
import type { ActionRun } from "./options";
import { readAction, readAgent, type Reading } from "./readings";
import type { RunAfterWait } from "./types";

// While CI runs, how often its checks are asked about (the footer's own cadence).
const CI_POLL_MS = 20_000;
// How often a background run being waited on is asked about.
const RUN_POLL_MS = 3_000;

function waitsOn(on: RunAfterWait["on"]): RunAfterWait[] {
  return Object.values(useRunAfter.getState().waits).filter((w) => w.on === on);
}

function projectOf(name: string) {
  return useAppStore.getState().projects.find((p) => p.name === name);
}

/** The checkout's branch now, or null when it can't be told. */
async function branchAt(root: string): Promise<string | null> {
  try {
    const status = (await GitStatus(root)) as { branch?: string; detached?: boolean } | null;
    if (!status) return null;
    return status.detached ? "" : (status.branch ?? null);
  } catch {
    return null;
  }
}

function rerunWait(wait: RunAfterWait): RunAfterWait {
  return { ...wait, armedAt: 0, now: "", state: null };
}

/** Runs it as a click would, with the answers given when it was armed. */
export function runWaited(wait: RunAfterWait): void {
  useAppStore.getState().triggerRemoteAction(wait.project, wait.action, wait.inputValues, true);
}

async function settle(wait: RunAfterWait, reading: Reading, state: Record<string, unknown> | null): Promise<void> {
  if (reading.outcome === "wait") {
    if (reading.now !== wait.now || JSON.stringify(state) !== JSON.stringify(wait.state ?? null)) {
      await RunAfterUpdate(wait.project, wait.action, reading.now, state).catch(() => {});
    }
    return;
  }
  const taken = await takeRunAfter(wait.project, wait.action).catch(() => null);
  if (!taken) return;
  if (reading.outcome === "pass") {
    runWaited(taken);
    announceStarted(taken);
    return;
  }
  announceFailed(taken, reading.reason, {
    runAnyway: () => runWaited(taken),
    waitAgain: taken.on === "ciPassed" ? () => void RunAfterArm(rerunWait(taken)).catch(() => {}) : undefined,
  });
}

function checkAgents(): void {
  const titles = useTerminalTitles.getState().byProject;
  for (const wait of waitsOn("agentFinished")) {
    const project = projectOf(wait.project);
    const known = project && !project.statusUnknown ? project : undefined;
    const tabs = titles[wait.project];
    const tabOpen = tabs ? wait.target in tabs : null;
    void settle(wait, readAgent(known, wait.target, tabOpen), wait.state);
  }
}

const asking = new Set<string>();

async function checkCi(wait: RunAfterWait): Promise<void> {
  const root = projectOf(wait.project)?.root;
  const key = `${wait.project}\u0000${wait.action}`;
  if (!root || asking.has(key)) return;
  asking.add(key);
  try {
    const [lookup, branch] = await Promise.all([fetchBranchCi(root), branchAt(root)]);
    if (branch === wait.target) {
      useBranchPr.getState().setEntry(root, { branch, ...lookup, checkedAt: Date.now() });
    }
    const reading = readCi(ciSeen(wait.state), lookup, branch, wait.target, Date.now() - wait.armedAt);
    const seen = reading.outcome === "wait" ? reading.seen : null;
    await settle(wait, reading, seen ? { ...seen } : wait.state);
  } finally {
    asking.delete(key);
  }
}

async function checkRuns(): Promise<void> {
  const byProject = new Map<string, RunAfterWait[]>();
  for (const wait of waitsOn("actionFinished")) {
    byProject.set(wait.project, [...(byProject.get(wait.project) ?? []), wait]);
  }
  for (const [project, waits] of byProject) {
    let runs: ActionRun[];
    try {
      runs = ((await BackgroundActionRuns(project)) as ActionRun[] | null) ?? [];
    } catch {
      continue;
    }
    for (const wait of waits) {
      const name = wait.chip.replace(/^after /, "");
      void settle(wait, readAction(runs.find((r) => r.runId === wait.target), name), wait.state);
    }
  }
}

// Watches every wait and, when what it waits for happens, runs its action the
// way a click would; when it can't happen any more, says why and offers to run
// it anyway. Main window only: a second runner would run everything twice.
export function startRunAfterRunner(): () => void {
  watchRunAfter();
  const ciAll = () => waitsOn("ciPassed").forEach((w) => void checkCi(w));
  const ciTimer = setInterval(ciAll, CI_POLL_MS);
  const runTimer = setInterval(() => {
    if (waitsOn("actionFinished").length) void checkRuns();
  }, RUN_POLL_MS);
  const offStatus = onStatusEntriesChange(checkAgents);
  const offTitles = useTerminalTitles.subscribe((s, prev) => {
    if (s.byProject !== prev.byProject) checkAgents();
  });
  const offWaits = useRunAfter.subscribe((s, prev) => {
    if (s.waits === prev.waits) return;
    for (const wait of Object.values(s.waits)) {
      const before = prev.waits[`${wait.project}\u0000${wait.action}`];
      if (before?.armedAt === wait.armedAt) continue;
      if (wait.on === "ciPassed") void checkCi(wait);
      else if (wait.on === "actionFinished") void checkRuns();
      else checkAgents();
    }
  });
  return () => {
    clearInterval(ciTimer);
    clearInterval(runTimer);
    offStatus();
    offTitles();
    offWaits();
  };
}
