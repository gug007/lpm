import { talkPlanParts, type TalkPlan } from "./plan";

// Where a run has got to: the part, and the step within a steps part (0 for
// any other part).
export interface TalkCursor {
  part: number;
  step: number;
}

export type TalkRowStatus = "idle" | "running" | "done" | "failed";

export interface TalkRunState {
  phase: string;
  at: TalkCursor | null;
  // Why the run stopped at `at`, when it did ("" when its own toast said why).
  stuck: string | null;
  done: boolean;
}

// The units a run goes through, in order: each step of a steps part, one for any other.
export function talkUnits(plan: TalkPlan): TalkCursor[] {
  return talkPlanParts(plan).flatMap((one, part) =>
    one.kind === "steps" ? one.steps.map((_, step) => ({ part, step })) : [{ part, step: 0 }],
  );
}

export const talkBefore = (a: TalkCursor, b: TalkCursor) => a.part < b.part || (a.part === b.part && a.step < b.step);

// Where one unit of the plan stands in the run: done before where it's got
// to, running or failed there, idle after.
export function talkUnitStatus(s: TalkRunState, part: number, step: number): TalkRowStatus {
  if (s.done) return "done";
  if (s.phase !== "running" || !s.at) return "idle";
  const unit = { part, step };
  if (talkBefore(unit, s.at)) return "done";
  if (talkBefore(s.at, unit)) return "idle";
  return s.stuck === null ? "running" : "failed";
}

// Why the unit stopped the run, when it did and can say.
export function talkUnitError(s: TalkRunState, part: number, step: number): string {
  return s.stuck !== null && s.at?.part === part && s.at.step === step ? s.stuck : "";
}
