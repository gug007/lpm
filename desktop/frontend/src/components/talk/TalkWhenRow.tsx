import { Clock } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import type { TalkPlan } from "../../talk/plan";
import {
  clockValue,
  fromLocalDateTime,
  localDateTimeValue,
  talkWhenChoice,
  talkWhenChoices,
  talkWhenTakesDate,
  talkWhenText,
  withClock,
  withWhenChoice,
  type TalkWhenChoice,
} from "../../talk/when";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow, type TalkRowStatus } from "./TalkPlanRow";
import { TalkShown } from "./TalkShown";
import { TALK_TIME_FIELD, TALK_VALUE_MENU } from "./talkStyles";

// The menu reads the way the plan runs; the field beside it holds the time.
function triggerLabel(plan: TalkPlan, choice: TalkWhenChoice): string {
  if (plan.when !== "at") return talkWhenText(plan);
  if (choice === "once") return plan.kind === "send" ? "At" : "Once";
  return talkWhenChoices(plan.kind).find((c) => c.id === choice)?.label ?? "";
}

interface TalkWhenRowProps {
  plan: TalkPlan;
  // A "parts" plan's part the row belongs to.
  part?: number;
  status: TalkRowStatus;
  last?: boolean;
  onPicked: () => void;
}

// When the plan runs: a menu of the ways it can, and the time it runs at once
// one is picked. A repeating plan edits its clock, and a weekly one its day too.
export function TalkWhenRow({ plan, part, status, last = false, onPicked }: TalkWhenRowProps) {
  const running = useTalkStore((s) => s.phase === "running");
  const { edit } = useTalkStore.getState();
  const choice = talkWhenChoice(plan);
  const setAt = (at: number | null) => {
    if (at !== null) edit({ at }, part);
  };

  return (
    <TalkPlanRow icon={<Clock size={14} />} status={status} last={last} title="When">
      {running ? (
        <TalkShown>{talkWhenText(plan)}</TalkShown>
      ) : (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <TalkPickMenu
            ariaLabel="Change when it runs"
            picks={talkWhenChoices(plan.kind)}
            picked={choice}
            onPick={(id) => {
              edit(withWhenChoice(plan, id as TalkWhenChoice), part);
              onPicked();
            }}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{triggerLabel(plan, choice)}</span>
          </TalkPickMenu>
          {plan.when === "at" &&
            (talkWhenTakesDate(plan) ? (
              <input
                type="datetime-local"
                aria-label="Date and time"
                value={localDateTimeValue(plan.at)}
                onChange={(e) => setAt(fromLocalDateTime(e.target.value))}
                className={TALK_TIME_FIELD}
              />
            ) : (
              <input
                type="time"
                aria-label="Time"
                value={clockValue(plan.at)}
                onChange={(e) => setAt(withClock(plan.at, e.target.value))}
                className={TALK_TIME_FIELD}
              />
            ))}
        </div>
      )}
    </TalkPlanRow>
  );
}
