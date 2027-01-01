import { formatBytes } from "../syncApi";
import { formatSshTarget, type SshTarget } from "./sshTarget";

// Setting up a server over SSH (peersshsetup.rs): the steps it reports, the
// questions it can stop on, and what the sheet shows for each.

export const SERVER_SETUP_EVENT = "server-setup-progress";

export const SETUP_STEPS = ["reach", "check", "download", "install", "pair", "ready"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type StepState = "todo" | "active" | "done" | "skipped" | "failed";

export interface StepView {
  step: SetupStep;
  state: StepState;
  detail?: string;
  bytes?: number;
  total?: number;
}

export interface SetupProgress extends StepView {
  id: string;
}

export type SetupNeed =
  | { kind: "trustHost"; keyType?: string | null; fingerprint?: string | null }
  | { kind: "password"; retry: boolean }
  | { kind: "sudoPassword"; retry: boolean };

export interface SetupAnswers {
  password?: string;
  sudoPassword?: string;
  trustHost?: boolean;
}

// Why a setup ended without a host. `output` is what the server's own commands
// printed last. `unsupported` is a server no second try gets lpm onto, with the
// `key` that signed in to it.
export interface SetupFailure {
  words: string;
  output?: string;
  unsupported?: boolean;
  key?: string;
  target?: SshTarget;
}

export interface SetupOutcome {
  paired?: { slug?: string };
  needs?: SetupNeed;
  stopped?: SetupFailure;
}

// The server to open one folder on, when lpm itself can't go there. Nothing
// once another server is typed: this is about the one that was tried.
export function folderInstead(failure: SetupFailure | null, typed: SshTarget | null): SshTarget | null {
  if (!failure?.unsupported || !failure.target || !typed) return null;
  if (formatSshTarget(typed) !== formatSshTarget(failure.target)) return null;
  return { ...typed, key: failure.key || typed.key };
}

// An error without words of its own is a command's output when it has lines.
export function failureOf(error: string, host: string): SetupFailure {
  const text = error.trim();
  if (!text.includes("\n")) return { words: text };
  return { words: `Setting up ${host} stopped. The last lines:`, output: text };
}

export function initialSteps(): StepView[] {
  return SETUP_STEPS.map((step) => ({ step, state: "todo" }));
}

// A step that starts implies every one before it has finished, so an earlier
// step left spinning is settled here. A run after an answer goes over the
// steps already done again; they stay done rather than spin a second time.
export function applyProgress(steps: StepView[], p: SetupProgress): StepView[] {
  const at = SETUP_STEPS.indexOf(p.step);
  if (at === -1) return steps;
  return steps.map((s, i) => {
    if (i === at) {
      if (p.state === "active" && s.state === "done") return s;
      const keepDetail = p.state === "active" && p.detail === undefined && s.state === "active";
      return {
        step: s.step,
        state: p.state,
        detail: keepDetail ? s.detail : p.detail,
        bytes: p.bytes,
        total: p.total,
      };
    }
    if (i < at && s.state === "active") return { ...s, state: "done" };
    return s;
  });
}

export function failActive(steps: StepView[]): StepView[] {
  return steps.map((s) => (s.state === "active" ? { ...s, state: "failed" } : s));
}

const TITLES: Record<SetupStep, [todo: string, active: string, done: string]> = {
  reach: ["Reach {host}", "Reaching {host}", "Reached {host}"],
  check: ["Check the server", "Checking the server", "Checked the server"],
  download: ["Download lpm", "Downloading lpm", "Downloaded lpm"],
  install: ["Install lpm", "Installing lpm", "Installed lpm"],
  pair: ["Pair with this computer", "Pairing with this computer", "Paired with this computer"],
  ready: ["Ready", "Ready", "Ready"],
};

export function stepTitle(view: StepView, host: string): string {
  const [todo, active, done] = TITLES[view.step];
  const title = view.state === "active" ? active : view.state === "done" ? done : todo;
  return title.replace("{host}", host);
}

// "12 of 37 MB" once the server has said how big the download is.
export function downloadDetail(view: StepView): string | undefined {
  if (view.step !== "download" || view.state !== "active" || view.bytes == null) return view.detail;
  if (!view.total) return formatBytes(view.bytes);
  const [, unit] = formatBytes(view.total).split(" ");
  const sameUnit = formatBytes(view.bytes).endsWith(` ${unit}`);
  const done = sameUnit ? formatBytes(view.bytes).split(" ")[0] : formatBytes(view.bytes);
  return `${done} of ${formatBytes(view.total)}`;
}

/** Where a setup is, in one line: "Downloading lpm · 18 of 37 MB". */
export function setupProgressText(steps: StepView[], host: string): string {
  const view = steps.find((s) => s.state === "active") ?? steps.findLast((s) => s.state === "done") ?? steps[0];
  const detail = downloadDetail(view);
  return detail ? `${stepTitle(view, host)} · ${detail}` : stepTitle(view, host);
}

export function downloadPercent(view: StepView): number | null {
  if (view.step !== "download" || view.state !== "active" || !view.total || view.bytes == null) {
    return null;
  }
  return Math.min(100, Math.round((view.bytes / view.total) * 100));
}
