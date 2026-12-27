import { CARRY_ON } from "../../conversation/notices";
import { useLimitContinue } from "../../hooks/useLimitContinue";
import { useLimitReset } from "../../hooks/useLimitReset";
import { useLimitSwitchOffer } from "../../hooks/useLimitSwitchOffer";
import { useNow } from "../../hooks/useNow";
import { continueAtReset, whenWords } from "../../sendLater/limitContinue";
import { limitAgentFor } from "../../sendLater/limitReset";
import { requestClaudeTabMoves } from "../../store/claudeTabMoves";
import { okToUseAccount } from "../../store/orgAccountQuestion";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCarryOnButton } from "./BoardCarryOnButton";
import { choiceClass } from "./boardChoice";

/** The ways on from a plan's limit: continue by itself once the limit resets,
 *  or now on another account with room. With neither known, try again. */
export function BoardLimitActions({ project, target }: { project: Pick<ProjectInfo, "name" | "isRemote">; target: TerminalTargetInfo }) {
  const now = useNow(true, 60_000);
  const agent = target.agent ?? "";
  const limit = useLimitReset(project.name, limitAgentFor(agent, project.isRemote), now, target.id);
  const offer = useLimitSwitchOffer(project.name, target.id);
  const waiting = useLimitContinue(project.name, target.historyKey, now);
  // A limit with room left isn't the one that stopped it.
  const reset = limit && limit.usedPercent >= 100 ? limit : null;

  const continueOn = async (account: string) => {
    if (await okToUseAccount([project.name], account, "tab")) requestClaudeTabMoves(project.name, [target.id], account);
  };

  if (!waiting && !reset && !offer) return <BoardCarryOnButton project={project.name} target={target} />;
  return (
    <>
      {waiting ? (
        <>
          <span className="mr-1 text-[11px] text-[var(--text-secondary)]">{waiting.says}</span>
          <button type="button" onClick={waiting.cancel} className={choiceClass(false)}>
            Cancel
          </button>
        </>
      ) : (
        reset && (
          <button
            type="button"
            onClick={() => continueAtReset(project.name, target, reset.at)}
            title={`Tells the agent to ${CARRY_ON} once its ${reset.window} limit resets`}
            className={choiceClass(true)}
          >
            Continue {whenWords(reset.at, now)}
          </button>
        )
      )}
      {offer && (
        <button
          type="button"
          onClick={() => void continueOn(offer.account)}
          title="Moves this conversation to that account"
          className={choiceClass(!waiting && !reset)}
        >
          Continue on {offer.label}
        </button>
      )}
    </>
  );
}
