import type { LimitStop } from "../../claudeLimitStop";
import { windowName } from "../../claudePoolText";
import { CARRY_ON } from "../../conversation/notices";
import type { useLimitContinue } from "../../hooks/useLimitContinue";
import { continueAtReset, whenWords } from "../../sendLater/limitContinue";
import { afterReset } from "../../sendLater/limitReset";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import { LIMIT_BUTTON, LIMIT_PRIMARY } from "./limitButton";

interface LimitResetActionsProps {
  projectName: string;
  target: TerminalTargetInfo;
  stop: LimitStop;
  // What is already set for the reset, from here, the board or the composer.
  continues: ReturnType<typeof useLimitContinue>;
  now: number;
}

/** Continues the conversation by itself once its limit resets, or takes that
 *  back. */
export function LimitResetActions({ projectName, target, stop, continues, now }: LimitResetActionsProps) {
  if (continues) {
    return (
      <>
        <span className="min-w-0 text-[var(--text-secondary)]">{continues.says}</span>
        <button type="button" onClick={continues.cancel} className={LIMIT_BUTTON}>
          Cancel
        </button>
      </>
    );
  }
  const at = afterReset(stop.resetsAt);
  return (
    <button
      type="button"
      title={`Tells Claude to ${CARRY_ON} once its ${windowName(stop.window ?? null)} resets`}
      // The bar can outlast the reset by a tick: a click then still counts.
      onClick={() => continueAtReset(projectName, target, Math.max(at, Date.now() + 1000))}
      className={LIMIT_PRIMARY}
    >
      Continue {whenWords(at, now)}
    </button>
  );
}
