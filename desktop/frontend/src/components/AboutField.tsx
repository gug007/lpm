import { useLayoutEffect, useMemo, useRef } from "react";
import { linksIn } from "../aboutLinks";
import { plural } from "../projectArchive";
import { AboutLinkChip } from "./AboutLinkChip";
import { FIELD_CLASS } from "./ui/fields";

const ABOUT_PLACEHOLDER = "What it's for, with links to the ticket or thread";

const LINE_PX = 18;
const PAD_PX = 14;

interface AboutFieldProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  maxLines?: number;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}

// A project's About as it's typed: one line while empty, growing with its text
// up to `maxLines` and then scrolling, with the links it holds listed under it.
export function AboutField({ value, onChange, ariaLabel, maxLines = 8, autoFocus, onKeyDown }: AboutFieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const links = useMemo(() => linksIn(value), [value]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const max = maxLines * LINE_PX + PAD_PX;
    el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
    el.style.overflowY = el.scrollHeight + 2 > max ? "auto" : "hidden";
  }, [value, maxLines]);

  return (
    <div className="min-w-0">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        placeholder={ABOUT_PLACEHOLDER}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`${FIELD_CLASS} block resize-none px-3 py-[7px] leading-[18px]`}
      />
      {links.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
          <span>{plural(links.length, "link")}:</span>
          {links.map((link) => (
            <AboutLinkChip key={link.url} link={link} />
          ))}
        </div>
      )}
    </div>
  );
}
