import type { SidebarRowLayout } from "../sidebarRowLayout";
import { Toggle } from "./ui/Toggle";

type DetailToggle = keyof Pick<SidebarRowLayout, "hideDefaultBranch" | "prStateWord" | "checksOnlyFailing" | "linkNames">;

// How some details read, the same on a project row and a board card.
export const DETAIL_TOGGLES: { key: DetailToggle; label: string }[] = [
  { key: "hideDefaultBranch", label: "Hide the default branch" },
  { key: "prStateWord", label: "Name a pull request's state" },
  { key: "checksOnlyFailing", label: "Checks only when not passing" },
  { key: "linkNames", label: "Name each link" },
];

/** One on/off option under a builder's layout. */
export function RowLayoutToggleRow({
  label,
  enabled,
  onChange,
}: {
  label: string;
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-8 items-center justify-between gap-3 text-[12.5px] text-[var(--text-secondary)]">
      {label}
      <Toggle aria-label={label} enabled={enabled} onChange={onChange} />
    </label>
  );
}
