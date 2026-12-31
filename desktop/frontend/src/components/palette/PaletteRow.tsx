import { chordLabel } from "../../keys";
import { titleParts, type Scored } from "../../palette/match";
import type { PaletteTone } from "../../palette/types";
import { PaletteKindIcon } from "./PaletteKindIcon";

const TONE_DOT: Record<PaletteTone, string> = {
  green: "bg-[var(--accent-green)]",
  amber: "bg-[var(--accent-amber)]",
  red: "bg-[var(--accent-red)]",
  blue: "bg-[var(--accent-blue)]",
  violet: "bg-[var(--accent-violet)]",
  muted: "bg-[var(--text-muted)]/50",
};

const TONE_TEXT: Record<PaletteTone, string> = {
  green: "text-[var(--accent-green)]",
  amber: "text-[var(--accent-amber)]",
  red: "text-[var(--accent-red)]",
  blue: "text-[var(--accent-blue)]",
  violet: "text-[var(--accent-violet-text)]",
  muted: "text-[var(--text-muted)]",
};

export function PaletteRow({
  row,
  id,
  active,
  onPick,
  onHover,
}: {
  row: Scored;
  id: string;
  active: boolean;
  onPick: () => void;
  onHover: () => void;
}) {
  const { item } = row;
  const statusTone = item.statusTone ?? item.tone ?? "muted";
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      onMouseMove={active ? undefined : onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      className={`flex min-h-8 cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] ${
        active ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
    >
      <span className="flex w-4 shrink-0 items-center justify-center text-[var(--text-muted)]">
        {item.tone ? (
          <span className={`h-2 w-2 rounded-full ${TONE_DOT[item.tone]}`} />
        ) : item.emoji ? (
          <span className="text-[13px] leading-none">{item.emoji}</span>
        ) : (
          <PaletteKindIcon kind={item.kind} icon={item.icon} />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className={`truncate ${item.dim ? (active ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]") : ""}`}>
            {titleParts(item.title, row.ranges).map((part, i) =>
              part.match ? (
                <mark key={i} className="rounded-sm bg-[var(--accent-amber)]/25 text-inherit">
                  {part.text}
                </mark>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </span>
          {item.detail && <span className="min-w-0 shrink truncate text-xs text-[var(--text-muted)]">{item.detail}</span>}
        </span>
        {item.snippet && (
          <span className="truncate text-xs text-[var(--text-muted)]">
            {item.snippet.before}
            <mark className="rounded-sm bg-[var(--accent-amber)]/25 text-[var(--text-secondary)]">{item.snippet.found}</mark>
            {item.snippet.after}
          </span>
        )}
      </span>
      {item.status && (
        <span className={`shrink-0 text-xs tabular-nums ${TONE_TEXT[statusTone]}`}>
          {item.status}
        </span>
      )}
      {item.shortcut && (
        <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">{item.shortcut}</span>
      )}
      {active && item.alt && item.altOnRow && (
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
          {chordLabel({ key: "Enter", meta: true })} {item.alt.label}
        </span>
      )}
      {active && (
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{item.open.label}</span>
      )}
    </div>
  );
}
