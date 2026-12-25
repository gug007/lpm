import type { ReactNode, Ref } from "react";
import { ChevronDown } from "lucide-react";
import { AboutField } from "./AboutField";
import { CopyRunConfig } from "./CopyRunConfig";
import { CopyMacSelect, type CopyTargetOption } from "./CopyMacSelect";
import type { ComposerHistory, ComposerValue } from "./InputComposer";
import { FIELD_CLASS } from "./ui/fields";
import type { ActionInfo, AICLI, CopyOverride, CopyRunMode } from "../types";

interface CopyRowProps {
  index: number;
  label: string;
  onLabelChange: (value: string) => void;
  about: string;
  onAboutChange: (value: string) => void;
  labelRef?: Ref<HTMLInputElement>;
  override: CopyOverride | null;
  // What a copy with its own agent is told until it has a prompt of its own.
  sharedPrompt: ComposerValue;
  // What the dialog makes: "copy" or "worktree".
  item: string;
  // Who else gets the shared prompt, in words: "the other copies".
  others: string;
  summary: string;
  expanded: boolean;
  onToggleExpand: () => void;
  actions: ActionInfo[];
  // The agent in the terminal the prompt was typed for, if it was.
  tabAgent: AICLI | null;
  onChangeMode: (mode: CopyRunMode) => void;
  onPatchOverride: (patch: Partial<CopyOverride>) => void;
  targets?: CopyTargetOption[];
  target?: string;
  onTargetChange?: (name: string) => void;
  history?: ComposerHistory;
  aiCwd?: string;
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
  override,
  sharedPrompt,
  item,
  others,
  summary,
  expanded,
  onToggleExpand,
  actions,
  tabAgent,
  onChangeMode,
  onPatchOverride,
  targets,
  target,
  onTargetChange,
  history,
  aiCwd,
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
        title={`Run on this copy — ${summary}`}
        className={`flex w-full items-center justify-end gap-1 text-[12px] font-medium transition-colors ${
          override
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
        <AboutField value={about} onChange={onAboutChange} ariaLabel={`About copy ${index + 1}`} maxLines={4} />
      </div>

      {expanded && (
        <div className="col-span-3 ml-[1.625rem] mb-1 mt-2">
          <CopyRunConfig
            actions={actions}
            tabAgent={tabAgent}
            override={override}
            sharedPrompt={sharedPrompt}
            item={item}
            others={others}
            onChangeMode={onChangeMode}
            onPatchOverride={onPatchOverride}
            history={history}
            aiCwd={aiCwd}
          />
        </div>
      )}
    </div>
  );
}
