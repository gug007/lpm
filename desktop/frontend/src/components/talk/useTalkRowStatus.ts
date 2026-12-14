import { useShallow } from "zustand/react/shallow";
import { useTalkStore } from "../../store/talk";
import { talkUnitError, talkUnitStatus, type TalkRowStatus } from "../../talk/progress";

interface TalkUnit {
  status: TalkRowStatus;
  // The rest of a part that is one unit: its first row carries the unit's
  // status, and these turn done with it.
  rest: TalkRowStatus;
  // Why the unit stopped the run, when it did and can say.
  error: string;
}

export function useTalkUnit(part = 0, step = 0): TalkUnit {
  const { status, error } = useTalkStore(
    useShallow((s) => ({ status: talkUnitStatus(s, part, step), error: talkUnitError(s, part, step) })),
  );
  return { status, error, rest: status === "done" ? "done" : "idle" };
}
