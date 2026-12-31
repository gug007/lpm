import { useEffect, useRef } from "react";
import { BELOW_GB, CLEANUP_EVERY, lowSpaceText, nextCleanupText, UNUSED_DAYS } from "../../autoCleanup";
import { autoKinds } from "../../autoCleanupItems";
import { NO_PICKS } from "../../diskPicks";
import type { useAutoCleanup } from "../../hooks/useAutoCleanup";
import { MACHINE } from "../../machineWords";
import { plural } from "../../projectArchive";
import { useDisk } from "../../store/disk";
import { listNames } from "../ignored/syncWords";
import { SettingsSelect } from "../SettingsSelect";
import { CARD_CLASS } from "../ui/fields";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Toggle } from "../ui/Toggle";
import { DiskAutomaticRow } from "./DiskAutomaticRow";
import { DiskHistory } from "./DiskHistory";
import { DiskLastCleanup } from "./DiskLastCleanup";
import { DiskWouldClean } from "./DiskWouldClean";

const CACHES = " Download caches go about once a month, even if you use them, and sooner when space is low.";

/** Cleaning up what's ticked without being asked: whether, how often and what. */
export function DiskAutomatic({ machine, auto }: { machine: string; auto: ReturnType<typeof useAutoCleanup> }) {
  const { settings, status, change } = auto;
  const { items, picks: ticked, memory, automaticFirst, disk } = useDisk();
  const ref = useRef<HTMLElement>(null);
  const isKnown = !!settings;
  useEffect(() => {
    if (automaticFirst && isKnown) ref.current?.scrollIntoView({ block: "nearest" });
  }, [automaticFirst, isKnown]);
  if (!settings) return null;
  const { on, every, unusedDays, belowGb, forGood } = settings;
  // An older lpm there goes by its own choice.
  const picks = memory === "older" ? NO_PICKS : ticked;
  const kinds = autoKinds(items, picks);
  const goes = memory === "unread" ? [] : [...kinds.goes, ...(forGood ? kinds.forGood : [])];
  // An older lpm there waits until a cache is unused, too.
  const isOlder = items.some((i) => i.group === "caches" && i.emptiedAt === undefined);
  const cachesGoAnyway = !isOlder && goes.some((g) => g.id === "caches");
  const next = status && nextCleanupText(status, Date.now(), machine ? "that computer" : `your ${MACHINE.noun}`);

  return (
    <section ref={ref} aria-label="Automatic cleanup" className={`divide-y divide-[var(--border)] ${CARD_CLASS}`}>
      <div className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Clean up automatically</h2>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            {on
              ? "lpm tells you what it cleaned each time."
              : "lpm can clean what's ticked for you, once you've stopped using it."}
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
          <DiskAutomaticRow label="Also clean up when free space is" warning={lowSpaceText(settings, disk)}>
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
          {(forGood || kinds.forGood.length > 0) && (
            <DiskAutomaticRow
              label={`Also clean ${listNames(kinds.forGood.map((g) => g.word)) || "what can't be restored"}`}
              text="You can't undo it, so lpm only does it if you say so here."
            >
              <Toggle
                aria-label="Also clean what can't be restored"
                enabled={!!forGood}
                onChange={(v) => void change({ forGood: v })}
              />
            </DiskAutomaticRow>
          )}
          <p className="text-pretty px-4 py-3 text-[12px] text-[var(--text-muted)]">
            {next}{" "}
            {goes.length > 0
              ? `It cleans what's ticked on this page: ${listNames(goes.map((g) => g.word))}. Never anything in use.${cachesGoAnyway ? CACHES : ""}`
              : "Nothing it can clean is ticked on this page."}
            {kinds.byHand.length > 0 && ` It leaves ${listNames(kinds.byHand.map((g) => g.word))} to you.`}
            {belowGb > 0 && ` With less than 10 GB free, it doesn't wait.`}
          </p>
        </>
      )}
      {memory !== "unread" && <DiskWouldClean settings={settings} picks={picks} />}
      {status?.last && <DiskLastCleanup status={status} />}
      <DiskHistory machine={machine} />
    </section>
  );
}
