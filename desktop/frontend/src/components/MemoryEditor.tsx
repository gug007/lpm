import { useEffect, useMemo, useRef, useState } from "react";
import { isImeComposing } from "../imeComposing";
import { diffTexts } from "../lineDiff";
import { enterHint } from "../shortcutHints";
import { ConversationDiff } from "./conversation/ConversationDiff";
import { MemoryConflictBar } from "./memory/MemoryConflictBar";
import type { MemoryEdit } from "./memory/useMemoryEdit";
import { BTN_SECONDARY_SM } from "./ui/buttons";

interface MemoryEditorProps {
  edit: MemoryEdit;
  saving: boolean;
  zoom: number;
  onChange: (text: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onAddMine: () => void;
}

const EDITOR_FONT_PX = 13;

// The Memory tab's raw-markdown editor. Agents write the same file, so the save
// is a compare-and-swap the pane runs against the text it started from.
export function MemoryEditor({ edit, saving, zoom, onChange, onCancel, onSave, onAddMine }: MemoryEditorProps) {
  const { draft, baseline, theirs, marked } = edit;
  const field = useRef<HTMLTextAreaElement>(null);
  const [comparing, setComparing] = useState(false);
  const changed = useMemo(
    () => (comparing && theirs !== null ? diffTexts(baseline, theirs) : null),
    [comparing, baseline, theirs],
  );
  const canSave = theirs === null && !saving && !marked && draft !== baseline;

  useEffect(() => {
    if (theirs === null) setComparing(false);
  }, [theirs]);

  const compare = () => {
    setComparing(!comparing);
    if (comparing) requestAnimationFrame(() => field.current?.focus());
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {theirs !== null && (
        <MemoryConflictBar
          theirs={theirs}
          saving={saving}
          comparing={comparing}
          onCompare={compare}
          onDrop={onCancel}
          onAdd={onAddMine}
        />
      )}
      {changed && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <ConversationDiff rows={changed} />
        </div>
      )}
      <textarea
        ref={field}
        value={draft}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if ((e.metaKey || e.ctrlKey) && (e.key === "Enter" || e.key.toLowerCase() === "s")) {
            e.preventDefault();
            if (canSave) onSave();
          } else if (e.key === "Escape") {
            e.preventDefault();
            if (theirs === null) onCancel();
          }
        }}
        spellCheck={false}
        autoFocus
        aria-label="Session text"
        style={{ fontSize: EDITOR_FONT_PX * zoom, lineHeight: 1.7 }}
        className={`min-h-0 w-full flex-1 resize-none bg-[var(--bg-primary)] px-8 py-5 font-mono text-[var(--text-primary)] focus:outline-none ${changed ? "hidden" : ""}`}
      />
      {theirs === null && (
        <div className="flex items-center gap-2 border-t border-[var(--border)] px-4 py-2.5">
          <span
            className={`flex-1 text-[11px] ${marked ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}
          >
            {marked
              ? "You both changed the marked lines. Keep what you want, take out the marks, then save."
              : `${enterHint({ meta: true }, "⏎")} save · esc cancel`}
          </span>
          <button type="button" onClick={onCancel} className={`${BTN_SECONDARY_SM} text-[var(--text-secondary)]`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!canSave}
            className="rounded-md bg-[var(--text-primary)] px-2.5 py-1 text-xs font-medium text-[var(--bg-primary)] transition-opacity disabled:opacity-40 hover:opacity-85"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}
