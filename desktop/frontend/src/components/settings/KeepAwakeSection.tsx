import { useState } from "react";
import { useKeepAwakeSession } from "../../hooks/useKeepAwakeSession";
import { FLOOR_CHOICES, tailChoices, tailLabel, type KeepAwakePrefs } from "../../keepAwake";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { Toggle } from "../ui/Toggle";
import { KeepAwakeNowRow } from "./KeepAwakeNowRow";
import { useRowReach, useSettingsTarget } from "./settingsTarget";
import { useMachineWords } from "./useMachineWords";

// Whether Keep awake is on, and how it holds the machine whichever mode is.
export function KeepAwakeSection() {
  const { machine } = useSettingsTarget();
  const shows = useRowReach();
  const names = useMachineWords();
  const shown = shows("general.keepAwakeTail");
  const session = useKeepAwakeSession(machine.kind === "peer" ? machine.slug : null, shown);
  const { state, error } = session;
  // A refusal shows by the control that asked.
  const [askedMode, setAskedMode] = useState(true);
  const setPrefs = (prefs: KeepAwakePrefs) => {
    setAskedMode(false);
    session.setPrefs(prefs);
  };

  if (!state?.supported || !shown) return null;

  return (
    <SettingsSection title="Keep awake">
      <KeepAwakeNowRow
        state={state}
        endsAt={session.endsAt}
        error={askedMode ? error : null}
        onMode={(mode) => {
          setAskedMode(true);
          session.set(mode);
        }}
      />
      <SettingsRow {...rowProps("general.keepAwakeTail", { names })}>
        <AnchoredSelect
          value={state.tailMinutes}
          options={tailChoices(state.tailMinutes)}
          onChange={(tailMinutes) => setPrefs({ tailMinutes })}
          label={tailLabel}
          ariaLabel="How long to stay awake after the last agent finishes"
          panelWidth={180}
          triggerClassName="w-36"
        />
      </SettingsRow>
      {state.countWaiting !== null && (
        <SettingsRow {...rowProps("general.keepAwakeWaiting", { names })}>
          <Toggle
            aria-label="Count agents that wait for me"
            enabled={state.countWaiting}
            onChange={(countWaiting) => setPrefs({ countWaiting })}
          />
        </SettingsRow>
      )}
      {state.screenSupported && (
        <SettingsRow {...rowProps("general.keepAwakeScreen", { names })}>
          <Toggle
            aria-label="Keep the screen on too"
            enabled={state.screen}
            onChange={(screen) => setPrefs({ screen })}
          />
        </SettingsRow>
      )}
      <SettingsRow
        {...rowProps("general.keepAwakeBattery", { names })}
        below={error && !askedMode ? <p className="mt-1 text-[11px] text-[var(--accent-red-text)]">{error}</p> : undefined}
      >
        <Toggle
          aria-label="Keep awake on battery"
          enabled={state.battery}
          onChange={(battery) => setPrefs({ battery })}
        />
      </SettingsRow>
      {state.battery && (
        <SettingsRow nested {...rowProps("general.keepAwakeFloor")}>
          <AnchoredSelect
            value={state.floor}
            options={FLOOR_CHOICES}
            onChange={(floor) => setPrefs({ floor })}
            label={(floor) => `${floor}%`}
            ariaLabel="Battery level to stop at"
            panelWidth={120}
            triggerClassName="w-24"
          />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
