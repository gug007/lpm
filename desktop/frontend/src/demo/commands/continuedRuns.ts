import type { SeedSession } from "../seed/types";

// The automation runs gone on with in a terminal: `claude --resume <id>` finds
// the turn to draw here.
const sessions = new Map<string, SeedSession>();

export const continuedRun = (sessionId: string | undefined) => (sessionId ? sessions.get(sessionId) : undefined);

interface ContinuedRun {
  project: string;
  label: string;
  emoji?: string;
  prompt: string;
  output: string;
  ageMs: number;
}

/** The tab that goes on with a run, as `continue_job_run` answers. */
export function continueRun({ project, label, emoji, prompt, output, ageMs }: ContinuedRun) {
  const sessionId = crypto.randomUUID();
  sessions.set(sessionId, {
    kind: "claude",
    task: { prompt, steps: [{ kind: "text", text: output }] },
    state: "done",
    ageMs,
  });
  const command = `claude --resume ${sessionId}`;
  return {
    project,
    task: {
      kind: "fork",
      command,
      label,
      emoji: emoji ?? "",
      startCmd: "claude",
      resumeCmd: command,
      claudeSession: { sourceProject: project, sessionId },
    },
  };
}
