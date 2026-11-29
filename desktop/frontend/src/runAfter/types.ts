// An action waiting to run once something else happens ("Run after › CI passes"
// in its menu). The list lives in Rust (run_after.rs) so every window and phone
// shows the same waits; the main window's runner watches and runs them.

export type RunAfterOn = "ciPassed" | "agentFinished" | "actionFinished";

/** Something an action can wait for, as it stands right now. */
export interface RunAfterOption {
  on: RunAfterOn;
  /** The branch, the agent's terminal, or the background run. */
  target: string;
  /** "CI passes on main". */
  label: string;
  /** "after CI": what the button wears while it waits. */
  chip: string;
  /** "4 running". */
  now: string;
  /** Nothing left to wait for, like CI that already passed. */
  disabled?: boolean;
}

export interface RunAfterWait extends RunAfterOption {
  project: string;
  action: string;
  actionLabel: string;
  inputValues: Record<string, string>;
  /** Millis. */
  armedAt: number;
  /** What the runner has seen so far, kept across a window reload. */
  state: Record<string, unknown> | null;
}

export function waitKey(project: string, action: string): string {
  return `${project}\u0000${action}`;
}
