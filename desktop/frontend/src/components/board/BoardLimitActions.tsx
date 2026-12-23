import { CARRY_ON } from "../../conversation/notices";
import { useLimitReset } from "../../hooks/useLimitReset";
import { useLimitSwitchOffer } from "../../hooks/useLimitSwitchOffer";
import { useNow } from "../../hooks/useNow";
import { cancelScheduled, scheduleWithUndo } from "../../sendLater/actions";
import { limitAgentFor } from "../../sendLater/limitReset";
import { promptStatus } from "../../sendLater/status";
import { dayOffset, whenInSentence } from "../../sendLater/time";
import { requestClaudeTabMoves } from "../../store/claudeTabMoves";
import { okToUseAccount } from "../../store/orgAccountQuestion";
import { useSendLater } from "../../store/sendLater";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCarryOnButton } from "./BoardCarryOnButton";
import { choiceClass } from "./boardChoice";

// "at 3:00 PM" today, "tomorrow 3:00 PM" after.
const whenWords = (at: number, now: number) => `${dayOffset(at, now) === 0 ? "at " : ""}${whenInSentence(at, now)}`;

/** The ways on from a plan's limit: continue by itself once the limit resets,
 *  or now on another account with room. With neither known, try again. */
export function BoardLimitActions({ project, target }: { project: ProjectInfo; target: TerminalTargetInfo }) {
  const now = useNow(true, 60_000);
  const agent = target.agent ?? "";
  const limit = useLimitReset(project.name, limitAgentFor(agent, project.isRemote), now, target.id);
  const offer = useLimitSwitchOffer(project.name, target.id);
  // Whatever was set for the reset, from here or from the composer. One that
  // missed its time no longer goes out by itself.
  const waiting = useSendLater((s) =>
    s.items.find(
      (item) =>
        item.kind === "limit" &&
        item.state !== "missed" &&
        item.projectName === project.name &&
        item.historyKey === target.historyKey,
    ),
  );
  const hold = useSendLater((s) => (waiting ? s.holds[waiting.id] : undefined));
  // A limit with room left isn't the one that stopped it.
  const reset = limit && limit.usedPercent >= 100 ? limit : null;

  const continueAtReset = (dueAt: number) =>
    void scheduleWithUndo(
      {
        projectName: project.name,
        historyKey: target.historyKey,
        terminalLabel: target.label,
        agent,
        text: CARRY_ON,
        images: {},
        dueAt,
        kind: "limit",
        repeatMs: 0,
      },
      null,
      "Couldn't schedule it",
    );

  const continueOn = async (account: string) => {
    if (await okToUseAccount([project.name], account, "tab")) requestClaudeTabMoves(project.name, [target.id], account);
  };

  if (!waiting && !reset && !offer) return <BoardCarryOnButton project={project.name} target={target} />;
  return (
    <>
      {waiting ? (
        <>
          <span className="mr-1 text-[11px] text-[var(--text-secondary)]">
            {waiting.state === "due"
              ? promptStatus(waiting, hold, now).title
              : `Continues ${whenWords(waiting.dueAt, now)}`}
          </span>
          <button type="button" onClick={() => void cancelScheduled(waiting)} className={choiceClass(false)}>
            Cancel
          </button>
        </>
      ) : (
        reset && (
          <button
            type="button"
            onClick={() => continueAtReset(reset.at)}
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
