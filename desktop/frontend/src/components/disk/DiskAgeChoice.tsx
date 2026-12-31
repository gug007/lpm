import { ALL_OF_IT, chosenDays } from "../../diskAge";
import type { DiskItem } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { plural } from "../../projectArchive";
import { useDisk } from "../../store/disk";
import { SegmentedControl } from "../ui/SegmentedControl";

const NAMES: Readonly<Record<number, string>> = { 7: "1 week", 30: "1 month" };

/** How much of a ticked item goes: only what nothing used for a while, or all of it. */
export function DiskAgeChoice({ item }: { item: DiskItem }) {
  const days = useDisk((s) => chosenDays(item, s.picks));
  const pickAge = useDisk((s) => s.pickAge);
  const option = (value: number, name: string, bytes: number) => ({
    value: String(value),
    label: (
      <span className="whitespace-nowrap tabular-nums">
        {name} <span className={value === days ? "text-[var(--text-secondary)]" : ""}>{formatDisk(bytes)}</span>
      </span>
    ),
  });
  return (
    <div className="mb-0.5 mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pl-[26px] pr-10 text-[12px]">
      <span className="text-[var(--text-secondary)]">Only what wasn't used for</span>
      <SegmentedControl
        ariaLabel="Only what wasn't used for"
        value={String(days)}
        options={[
          ...(item.aged ?? []).map((part) => option(part.days, NAMES[part.days] ?? plural(part.days, "day"), part.bytes)),
          option(ALL_OF_IT, "All", item.bytes),
        ]}
        onChange={(value) => pickAge(item, Number(value))}
      />
    </div>
  );
}
