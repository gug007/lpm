import { useRef, useState, type CSSProperties } from "react";
import { CHIP_ICONS } from "../chipIcons";
import { CHIP_KINDS, chipFailed, type ChipSpec } from "../composerChips";
import { ConversationPromptChipCard } from "./ConversationPromptChipCard";

// A mention in a sent prompt, drawn as the composer drew it. A click shows
// what it stood for.
export function ConversationPromptChip({ text, spec }: { text: string; spec: ChipSpec }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const Icon = CHIP_ICONS[spec.kind];
  const hue = CHIP_KINDS[spec.kind].hue;
  return (
    <>
      <button
        ref={button}
        type="button"
        title={spec.title}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget.getBoundingClientRect())}
        style={{ "--chip-hue": `var(--chip-${hue ?? "sky"})` } as CSSProperties}
        className="mx-0.5 inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg bg-[color-mix(in_srgb,var(--chip-hue)_14%,transparent)] py-0.5 pl-0.5 pr-2 align-middle text-[12px] font-medium leading-4 text-[color-mix(in_srgb,var(--chip-hue)_45%,var(--text-primary))] transition-colors hover:bg-[color-mix(in_srgb,var(--chip-hue)_24%,transparent)]"
      >
        <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md bg-[var(--terminal-bg,var(--bg-primary))]">
          <Icon size={12} aria-hidden="true" />
          {chipFailed(text, spec) && (
            <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-red)]" />
          )}
        </span>
        <span className="max-w-[160px] truncate">{spec.label}</span>
        {spec.detail && <span className="max-w-[180px] truncate font-normal opacity-70">{spec.detail}</span>}
      </button>
      {anchor && (
        <ConversationPromptChipCard
          text={text}
          spec={spec}
          anchor={anchor}
          trigger={button}
          onClose={() => setAnchor(null)}
        />
      )}
    </>
  );
}
