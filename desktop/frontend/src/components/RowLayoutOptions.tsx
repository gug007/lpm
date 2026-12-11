import type { ChangesSince, SidebarRowLayout } from "../sidebarRowLayout";
import { DETAIL_TOGGLES, RowLayoutToggleRow } from "./RowLayoutToggleRow";
import { SegmentedControl } from "./ui/SegmentedControl";

type Options = Pick<
  SidebarRowLayout,
  "hideDefaultBranch" | "changesSince" | "prStateWord" | "checksOnlyFailing" | "linkNames"
>;

interface RowLayoutOptionsProps {
  options: Options;
  onChange: (patch: Partial<Options>) => void;
}

const SINCE: { value: ChangesSince; label: string }[] = [
  { value: "commit", label: "Last commit" },
  { value: "branch", label: "Branch start" },
];

/** How some details read: the default branch, what changes count from. */
export function RowLayoutOptions({ options, onChange }: RowLayoutOptionsProps) {
  const toggle = ({ key, label }: (typeof DETAIL_TOGGLES)[number]) => (
    <RowLayoutToggleRow key={key} label={label} enabled={options[key]} onChange={(on) => onChange({ [key]: on })} />
  );
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-3.5 py-2">
      {toggle(DETAIL_TOGGLES[0])}
      <div className="flex min-h-8 items-center justify-between gap-3 text-[12.5px] text-[var(--text-secondary)]">
        Changes since
        <SegmentedControl
          ariaLabel="Changes since"
          value={options.changesSince}
          options={SINCE}
          onChange={(changesSince) => onChange({ changesSince })}
        />
      </div>
      {DETAIL_TOGGLES.slice(1).map(toggle)}
    </div>
  );
}
