import type { ReactNode, Ref } from "react";
import { ChevronDown } from "lucide-react";
import { AboutField } from "./AboutField";
import { CopyMacSelect, type CopyTargetOption } from "./CopyMacSelect";
import { FIELD_CLASS } from "./ui/fields";

interface CopyRowProps {
  index: number;
  label: string;
  onLabelChange: (value: string) => void;
  about: string;
  onAboutChange: (value: string) => void;
  labelRef?: Ref<HTMLInputElement>;
  // Whether it has a run of its own.
  own: boolean;
  // What the dialog makes: "copy" or "worktree".
  item: string;
  summary: string;
  expanded: boolean;
  onToggleExpand: () => void;
  // What it runs, to change; shown while expanded.
  runConfig: ReactNode;
  targets?: CopyTargetOption[];
  target?: string;
  onTargetChange?: (name: string) => void;
  // Sits beside the label: the model this copy's agent starts with.
  modelSelect?: ReactNode;
}

export function CopyRow({
  index,
  label,
  onLabelChange,
  about,
  onAboutChange,
  labelRef,
  own,
  item,
  summary,
  expanded,
  onToggleExpand,
  runConfig,
  targets,
  target,
  onTargetChange,
  modelSelect,
}: CopyRowProps) {
  const showTargets = targets !== undefined && targets.length > 1 && onTargetChange !== undefined;
  return (
    <div className="grid grid-cols-[1rem_1fr_6.5rem] items-center gap-2.5">
      <span className="text-right text-[12px] tabular-nums text-[var(--text-muted)]">
        {index + 1}
      </span>
      <div className="flex min-w-0 items-center gap-2">
        <input
          value={label}
          onChange={(e) => onLabelChange(e.target.value)}
          ref={labelRef}
          aria-label={`Label of ${item} ${index + 1}`}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="Auto-named"
          className={`${FIELD_CLASS} h-9 min-w-0 flex-1 px-3`}
        />
        {modelSelect}
        {showTargets && (
          <CopyMacSelect
            options={targets}
            value={target ?? targets[0].name}
            onChange={onTargetChange}
          />
        )}
      </div>
      <button
        type="button"
        onClick={onToggleExpand}
        title={`Run on this ${item} — ${summary}`}
        className={`flex w-full items-center justify-end gap-1 text-[12px] font-medium transition-colors ${
          own
            ? "text-[var(--accent-cyan)]"
            : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
        }`}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      <div className="col-start-2 -mt-1 mb-1">
        <AboutField value={about} onChange={onAboutChange} ariaLabel={`About ${item} ${index + 1}`} maxLines={4} />
      </div>

      {expanded && <div className="col-span-3 ml-[1.625rem] mb-1 mt-2">{runConfig}</div>}
    </div>
  );
}
