/** One of the two scripts a project runs for its copies (copy_scripts.rs). */
export interface CopyScript {
  /** What runs; empty for nothing. */
  command: string;
  /** The one in the repo's .lpm.yml, or empty. */
  repo: string;
  /** The repo's, not allowed yet, so it doesn't run. */
  held: boolean;
}

export interface CopyScripts {
  setup: CopyScript;
  cleanup: CopyScript;
}

/** Emitted when a deleted copy's cleanup script failed (copy_scripts.rs). */
export const CLEANUP_FAILED = "copy-cleanup-failed";

const SETUP_ENDS = ["Setup script failed", "Setup was stopped"];

/** A script's failure as a toast shows it: what happened, and what it printed. */
export function scriptFailure(message: string): { title: string; details?: string } {
  const [title, ...said] = message.split("\n");
  return { title, details: said.length > 0 ? said.join("\n") : undefined };
}

/** Whether making a copy stopped at its setup script: the copy itself is there. */
export const isSetupFailure = (message: string): boolean => SETUP_ENDS.some((end) => message.startsWith(end));

/** The recap beside the closed Advanced section. */
export function scriptsSummary({ setup, cleanup }: CopyScripts): string {
  if (setup.held || cleanup.held) return "The repo's scripts need your OK";
  const set = [setup.command && "Setup", cleanup.command && "Cleanup"].filter(Boolean);
  if (set.length === 0) return "No scripts";
  return set.length === 2 ? "Setup and cleanup scripts" : `${set[0]} script`;
}
