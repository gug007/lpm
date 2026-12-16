import { DEFAULT_QUIET_HOURS, type QuietHours } from "../../quietHours";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { Toggle } from "../ui/Toggle";
import { TimeInput } from "./TimeInput";
import { useRowReach, useSettingsTarget } from "./settingsTarget";

export function QuietHoursSection() {
  const { settings, update } = useSettingsTarget();
  const shows = useRowReach();
  if (!shows("notifications.quietHours")) return null;

  const hours = settings.quietHours ?? DEFAULT_QUIET_HOURS;
  const change = (patch: Partial<QuietHours>) => void update({ quietHours: { ...hours, ...patch } });

  return (
    <SettingsSection title="Quiet hours">
      <SettingsRow
        {...rowProps("notifications.quietHours")}
        details={
          <>
            <p>
              Several become one banner that says how many there were, with one sound. Turn quiet hours off early
              and it comes right away.
            </p>
            <p>
              What waits only a few minutes for an answer, like an agent asking to sign in, still shows a banner,
              without a sound.
            </p>
            <p>Toasts in lpm still show, and phones keep their own settings in lpm Link.</p>
          </>
        }
      >
        <Toggle aria-label="Quiet hours" enabled={hours.on} onChange={(on) => change({ on })} />
      </SettingsRow>
      {hours.on && (
        <SettingsRow
          nested
          label="Between"
          description={hours.from === hours.to ? "Pick two different times, or nothing waits" : undefined}
        >
          <span className="flex items-center gap-2">
            <TimeInput label="Quiet from" value={hours.from} onChange={(from) => change({ from })} />
            <span className="text-xs text-[var(--text-muted)]">and</span>
            <TimeInput label="Quiet until" value={hours.to} onChange={(to) => change({ to })} />
          </span>
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
