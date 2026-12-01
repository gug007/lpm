import type { LimitStop } from "./claudeLimitStop";

// What the backend puts before the JSON of a run that stopped at a limit
// (aigen_limit.rs).
const PREFIX = "ai-limit:";

/** A Claude run that stopped at its account's limit: the sentence to show
 *  where only text fits, and the stop with the account that has room. */
export class AILimitError extends Error {
  readonly stop: LimitStop;

  constructor(message: string, stop: LimitStop) {
    super(message);
    this.name = "AILimitError";
    this.stop = stop;
  }

  override toString(): string {
    return this.message;
  }
}

/** A command's rejection: a stop as an AILimitError, anything else as it was.
 *  Imports nothing at run time, so the command router can use it. */
export function liftAILimit(err: unknown): unknown {
  if (typeof err !== "string" || !err.startsWith(PREFIX)) return err;
  try {
    const failure = JSON.parse(err.slice(PREFIX.length)) as { message?: string; stop?: LimitStop };
    if (failure.stop) return new AILimitError(failure.message || "Claude hit its usage limit", failure.stop);
  } catch {
    // Not a stop after all: shown as it came.
  }
  return err;
}
