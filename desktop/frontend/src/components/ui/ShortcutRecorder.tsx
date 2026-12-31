import { Pencil } from "lucide-react";
import { parseShortcut, formatShortcut, type HeldCombos } from "../../shortcutParse";
import { useShortcutCapture } from "../../hooks/useShortcutCapture";
import type { CaptureResult } from "../../shortcutRecord";
import { SHORTCUT_BOX } from "../settings/shortcutBox";
import { ShortcutKeys } from "../settings/ShortcutKeys";

interface ShortcutRecorderProps {
  value: string;
  onChange: (next: string) => void;
  reserved?: HeldCombos;
  allowed?: ReadonlySet<string>;
  // Reads a key press while recording; lpm's own shortcuts by default.
  capture?: (event: KeyboardEvent) => CaptureResult;
  // What the button says for `value`.
  label?: (value: string) => string;
  // Turned off, for a shortcut that can go without keys.
  off?: boolean;
  // Offers "No keys" while it waits for new ones.
  onOff?: () => void;
  // Drawn faded, as while the feature it opens is off.
  dimmed?: boolean;
}

function shortcutLabel(value: string): string {
  const parsed = value ? parseShortcut(value) : null;
  return parsed ? formatShortcut(parsed) : "";
}

export function ShortcutRecorder({
  value,
  onChange,
  reserved,
  allowed,
  capture,
  label = shortcutLabel,
  off = false,
  onOff,
  dimmed = false,
}: ShortcutRecorderProps) {
  const { recording, hint, toggle } = useShortcutCapture({ reserved, allowed, capture, onCapture: onChange });
  const text = off ? "" : label(value);
  const now = off ? "off" : text;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {recording && onOff && !off && (
          <button
            type="button"
            onClick={() => {
              onOff();
              toggle();
            }}
            className="h-8 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)]"
          >
            No keys
          </button>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-label={recording ? "Press the new keys" : `Change shortcut${now ? `, now ${now}` : ""}`}
          className={`group ${SHORTCUT_BOX} bg-[var(--bg-primary)] transition-colors ${
            recording
              ? "border-[var(--accent-cyan)]"
              : "border-[var(--border)] hover:border-[var(--text-muted)]"
          } ${dimmed && !recording ? "opacity-55" : ""}`}
        >
          {recording ? (
            <span className="px-1 text-[12px] font-medium text-[var(--text-secondary)]">Press keys…</span>
          ) : text ? (
            <ShortcutKeys label={text} />
          ) : (
            <span className="px-1 text-[12px] font-medium text-[var(--text-secondary)]">{off ? "Off" : "Set shortcut"}</span>
          )}
          {!recording && (
            <Pencil
              size={12}
              aria-hidden
              className="shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)]"
            />
          )}
        </button>
      </div>
      {hint && <span className="text-[11px] text-[var(--text-error,#e15252)]">{hint}</span>}
    </div>
  );
}
