import { CARRY_ON } from "../../conversation/notices";
import { useLimitContinue } from "../../hooks/useLimitContinue";
import { useLimitStop } from "../../hooks/useLimitStop";
import { useNow } from "../../hooks/useNow";
import { continueAtReset, whenWords } from "../../sendLater/limitContinue";
import { afterReset } from "../../sendLater/limitReset";
import { useTerminalTargets } from "../../store/terminalTargets";
import { LimitAwakeNote } from "../terminal/LimitAwakeNote";
import { LimitContinueAll } from "../terminal/LimitContinueAll";
import { PILL_BUTTON, QUIET_BUTTON, useConversationScope } from "./conversationScope";

// Continues the conversation by itself once its limit resets, as the board and
// the limit bar do, with every other tab the limit stopped if asked, or takes that back.
export function ConversationLimitReset({ terminalId, resetsAt }: { terminalId: string; resetsAt: number | null }) {
  const { projectName } = useConversationScope();
  const now = useNow(true, 30_000);
  const { stop } = useLimitStop(projectName, terminalId);
  const target = useTerminalTargets((s) => s.byProject[projectName]?.find((t) => t.id === terminalId));
  const continues = useLimitContinue(projectName, target?.historyKey, now);
  if (!target) return null;
  if (continues) {
    return (
      <>
        <span className="order-first w-full text-xs text-[var(--text-secondary)] empty:hidden">
          <LimitAwakeNote projectName={projectName} id={continues.id} at={continues.at} now={now}>
            {null}
          </LimitAwakeNote>
        </span>
        <span className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          {continues.says}
          <button type="button" onClick={continues.cancel} className={QUIET_BUTTON}>
            Cancel
          </button>
        </span>
      </>
    );
  }
  const reset = resetsAt ?? (stop?.kind === "limit" && stop.resetsAt > 0 ? stop.resetsAt * 1000 : null);
  if (reset === null || reset <= now) return null;
  const at = afterReset(reset / 1000);
  return (
    <>
      <button
        type="button"
        title={`Tells the agent to ${CARRY_ON} once its limit resets`}
        onClick={() => continueAtReset(projectName, target, at)}
        className={PILL_BUTTON}
      >
        Continue {whenWords(at, now)}
      </button>
      {stop?.kind === "limit" && (
        <LimitContinueAll projectName={projectName} target={target} stop={stop} visible className={QUIET_BUTTON} />
      )}
    </>
  );
}
