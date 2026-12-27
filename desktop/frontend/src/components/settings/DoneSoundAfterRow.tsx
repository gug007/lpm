import { DONE_SOUND_AFTER } from "../../doneSoundAfter";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSelect } from "../SettingsSelect";
import { useSettingsTarget } from "./settingsTarget";

/** Under the finished sound: how long a turn has to run before it's heard. */
export function DoneSoundAfterRow() {
  const { settings, update } = useSettingsTarget();
  return (
    <SettingsRow {...rowProps("notifications.doneSoundAfter")} nested>
      <SettingsSelect
        aria-label="Shortest turn that makes a sound"
        value={settings.doneSoundAfter ?? 0}
        onChange={(e) => void update({ doneSoundAfter: Number(e.target.value) || undefined })}
      >
        <option value={0}>Any length</option>
        {DONE_SOUND_AFTER.map(({ seconds, label }) => (
          <option key={seconds} value={seconds}>
            {label}
          </option>
        ))}
      </SettingsSelect>
    </SettingsRow>
  );
}
