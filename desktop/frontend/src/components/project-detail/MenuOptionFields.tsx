import { TriangleAlert } from "lucide-react";
import { useState, type FocusEvent } from "react";
import { GripVerticalIcon, TrashIcon } from "../icons";
import { lacksCommand, type MenuOptionText } from "./menuOptions";

interface MenuOptionFieldsProps {
  option: MenuOptionText;
  canRemove: boolean;
  onChange: (field: "label" | "cmd", value: string) => void;
  onRemove: () => void;
}

const INPUT =
  "rounded-lg border bg-[var(--bg-secondary)] px-3 py-2.5 text-[12px] text-[var(--text-primary)] outline-none transition focus:border-[var(--accent-cyan)] focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-cyan)_15%,transparent)]";
const GRID = "grid grid-cols-[auto_minmax(90px,0.8fr)_minmax(140px,1.4fr)_auto] items-center gap-x-2";

// A menu option's name and command. Left with a name alone, it says that the
// command is missing.
export function MenuOptionFields({ option, canRemove, onChange, onRemove }: MenuOptionFieldsProps) {
  const [left, setLeft] = useState(() => option.label.trim() !== "");
  const flagged = left && lacksCommand(option);
  const label = option.label.trim();
  const onBlur = (e: FocusEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setLeft(true);
  };
  return (
    <div className={GRID} onBlur={onBlur}>
      <span
        aria-hidden
        className="flex cursor-grab items-center justify-center text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
      >
        <GripVerticalIcon />
      </span>
      <input
        value={option.label}
        onChange={(e) => onChange("label", e.target.value)}
        placeholder="Label"
        className={`${INPUT} border-transparent`}
      />
      <input
        value={option.cmd}
        onChange={(e) => onChange("cmd", e.target.value)}
        placeholder="Command"
        aria-invalid={flagged || undefined}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className={`${INPUT} font-mono ${flagged ? "border-[var(--accent-amber)]/65" : "border-transparent"}`}
      />
      <button
        type="button"
        onClick={onRemove}
        disabled={!canRemove}
        aria-label="Remove option"
        className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
      >
        <TrashIcon />
      </button>
      {flagged && (
        <p role="status" className="col-start-3 mt-2 flex items-center gap-1.5 text-[12px] text-[var(--accent-amber-text)]">
          <TriangleAlert size={13} aria-hidden className="shrink-0" />
          <span className="min-w-0 break-words">
            {option.yamlOnly ? `Edit what ${label} opens in the YAML tab, or remove it` : `Say what ${label} runs, or remove it`}
          </span>
        </p>
      )}
    </div>
  );
}
