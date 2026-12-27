export type ClonePhase = "counting" | "compressing" | "receiving" | "resolving" | "checkout";

export const CLONE_PROGRESS_EVENT = "clone-progress";

// `share` is each phase's part of the whole clone, in percent.
export const CLONE_PHASES: { key: ClonePhase; title: string; unit: string; share: number }[] = [
  { key: "counting", title: "Counting objects", unit: "objects", share: 2 },
  { key: "compressing", title: "Compressing objects", unit: "objects", share: 3 },
  { key: "receiving", title: "Receiving objects", unit: "objects", share: 75 },
  { key: "resolving", title: "Resolving deltas", unit: "deltas", share: 12 },
  { key: "checkout", title: "Checking out files", unit: "files", share: 8 },
];

// One `clone-progress` event, as clonerun.rs sends it.
export interface CloneProgressEvent {
  id: string;
  phase: ClonePhase;
  percent: number | null;
  done: number | null;
  total: number | null;
  size: string | null;
  speed: string | null;
  finished: boolean;
}

export interface CloneProgress {
  phase: ClonePhase;
  percent: number | null;
  done: number | null;
  total: number | null;
  // How much has come down, kept once receiving is over.
  size: string | null;
  // Only while something is still coming down.
  speed: string | null;
  finished: boolean;
}

const order = (phase: ClonePhase) => CLONE_PHASES.findIndex((p) => p.key === phase);

export function phaseInfo(phase: ClonePhase) {
  return CLONE_PHASES[order(phase)] ?? CLONE_PHASES[0];
}

export function applyCloneProgress(prev: CloneProgress | null, e: CloneProgressEvent): CloneProgress | null {
  if (order(e.phase) < 0) return prev;
  if (prev && order(e.phase) < order(prev.phase)) return prev;
  return {
    phase: e.phase,
    percent: e.percent,
    done: e.done,
    total: e.total,
    size: e.size ?? prev?.size ?? null,
    speed: e.finished ? null : e.speed,
    finished: e.finished,
  };
}

// How far the whole clone has got. Git counts every phase from 0 again, and most
// of the wait is the download.
export function clonePercent(progress: CloneProgress | null): number | null {
  if (!progress) return null;
  const at = order(progress.phase);
  const before = CLONE_PHASES.slice(0, at).reduce((sum, p) => sum + p.share, 0);
  const within = progress.finished ? 100 : (progress.percent ?? 0);
  return Math.floor(before + (CLONE_PHASES[at].share * within) / 100);
}

export function countLabel(progress: CloneProgress): string | null {
  const { done, total } = progress;
  if (done == null) return null;
  const unit = phaseInfo(progress.phase).unit;
  const n = (v: number) => v.toLocaleString("en-US");
  return total != null ? `${n(done)} / ${n(total)} ${unit}` : `${n(done)} ${unit}`;
}
