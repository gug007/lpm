import { BELOW_GB, CLEANUP_EVERY, nextCleanupText, UNUSED_DAYS } from "../../autoCleanup";
import { useAutoCleanup } from "../../hooks/useAutoCleanup";
import { MACHINE } from "../../machineWords";
import { plural } from "../../projectArchive";
import { SettingsSelect } from "../SettingsSelect";
import { CARD_CLASS } from "../ui/fields";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Toggle } from "../ui/Toggle";
import { DiskAutomaticRow } from "./DiskAutomaticRow";
import { DiskLastCleanup } from "./DiskLastCleanup";
import { DiskWouldClean } from "./DiskWouldClean";

/** Cleaning up what's safe without being asked: whether, how often and what. */
export function DiskAutomatic({ machine }: { machine: string }) {
  const { settings, status, change } = useAutoCleanup(machine);
  if (!settings) return null;
  const { on, every, unusedDays, belowGb } = settings;
  const next = status && nextCleanupText(status, Date.now(), machine ? "that computer" : `your ${MACHINE.noun}`);

  return (
    <section aria-label="Automatic cleanup" className={`divide-y divide-[var(--border)] ${CARD_CLASS}`}>
      <div className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Clean up automatically</h2>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            {on
              ? "lpm tells you what it cleaned each time."
              : "lpm can clear the safe things for you, once you've stopped using them."}
          </p>
        </div>
        <Toggle aria-label="Clean up automatically" enabled={on} onChange={(v) => void change({ on: v })} />
      </div>
      {on && (
        <>
          <DiskAutomaticRow label="How often">
            <SegmentedControl
              ariaLabel="How often"
              value={every}
              options={CLEANUP_EVERY}
              onChange={(value) => void change({ every: value })}
            />
          </DiskAutomaticRow>
          <DiskAutomaticRow label="Only clean what I haven't used for">
            <SettingsSelect
              aria-label="Only clean what I haven't used for"
              value={unusedDays}
              onChange={(e) => void change({ unusedDays: Number(e.target.value) })}
            >
              {UNUSED_DAYS.map((days) => (
                <option key={days} value={days}>
                  {plural(days, "day")}
                </option>
              ))}
            </SettingsSelect>
          </DiskAutomaticRow>
          <DiskAutomaticRow label="Also clean up when free space is">
            <SettingsSelect
              aria-label="Also clean up when free space is"
              value={belowGb}
              onChange={(e) => void change({ belowGb: Number(e.target.value) })}
            >
              {BELOW_GB.map((gb) => (
                <option key={gb} value={gb}>
                  {gb === 0 ? "Never" : `Under ${gb} GB`}
                </option>
              ))}
            </SettingsSelect>
          </DiskAutomaticRow>
          <p className="text-pretty px-4 py-3 text-[12px] text-[var(--text-muted)]">
            {next} It only cleans what's under “Safe to clean”, and never anything in use.
            {belowGb > 0 && ` With less than 10 GB free, it doesn't wait.`}
          </p>
        </>
      )}
      <DiskWouldClean unusedDays={unusedDays} />
      {status?.last && <DiskLastCleanup status={status} />}
    </section>
  );
}
