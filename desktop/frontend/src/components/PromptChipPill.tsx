import type { CSSProperties } from "react";
import { CHIP_ICONS } from "./chipIcons";
import { CHIP_KINDS, type ChipSpec } from "./composerChips";

// What a waiting prompt carries, in its place among the words: the composer's
// chip, to look at only.
export function PromptChipPill({ spec }: { spec: ChipSpec }) {
  const Icon = CHIP_ICONS[spec.kind];
  return (
    <span
      style={{ "--chip-hue": `var(--chip-${CHIP_KINDS[spec.kind].hue ?? "sky"})` } as CSSProperties}
      className="mx-1.5 inline-flex max-w-full items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[color-mix(in_srgb,var(--chip-hue)_16%,transparent)] py-px pl-1.5 pr-2 align-middle text-[12px] font-medium leading-[17px] text-[color-mix(in_srgb,var(--chip-hue)_45%,var(--composer-fg))]"
    >
      <Icon size={12} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 max-w-[200px] truncate">{spec.label}</span>
      {spec.detail && <span className="min-w-0 max-w-[180px] truncate font-normal opacity-75">{spec.detail}</span>}
    </span>
  );
}
