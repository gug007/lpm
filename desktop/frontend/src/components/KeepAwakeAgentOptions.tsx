import type { KeepAwakePrefs, KeepAwakeState } from "../keepAwake";
import { KeepAwakeSubOption } from "./KeepAwakeSubOption";
import { KeepAwakeTailChips } from "./KeepAwakeTailChips";

// Under While agents work: how long to stay awake after them, whether those that
// wait for an answer count, and putting the machine to sleep at the end. That
// last one shows whatever the mode while it is set, as it can be from the phone.
export function KeepAwakeAgentOptions({
  state,
  detail,
  onChange,
}: {
  state: KeepAwakeState;
  /** What the row says while another mode is on. */
  detail: string;
  onChange: (prefs: KeepAwakePrefs) => void;
}) {
  const on = state.mode === "agents";
  return (
    <div className="flex w-full flex-col gap-0.5">
      {on ? <KeepAwakeTailChips value={state.tailMinutes} onChange={(tailMinutes) => onChange({ tailMinutes })} /> : detail}
      {on && state.countWaiting !== null && (
        <KeepAwakeSubOption
          id="keep-awake-waiting"
          checked={state.countWaiting}
          onChange={(countWaiting) => onChange({ countWaiting })}
        >
          Count agents that wait for me
        </KeepAwakeSubOption>
      )}
      {state.canSleep && (
        <KeepAwakeSubOption
          id="keep-awake-sleep"
          checked={state.sleepAfter}
          // With no agent at work there is nothing to wait for.
          disabled={!state.sleepAfter && !state.active}
          onChange={(sleepAfter) => onChange({ sleepAfter })}
        >
          Then put it to sleep
        </KeepAwakeSubOption>
      )}
    </div>
  );
}
