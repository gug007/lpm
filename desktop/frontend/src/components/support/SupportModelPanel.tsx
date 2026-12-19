import type { CSSProperties, MouseEvent, Ref } from "react";
import { agentLabel } from "../../aiLimit";
import type { SwitchableCLI } from "../../agentModelSwitch";
import { aiModelLabel, type AIEffortOption, type AIModelOption } from "../../types";
import { ComposerLevelSection } from "../ComposerLevelSection";
import { ComposerModelCaption } from "../ComposerModelCaption";
import { ComposerModelList } from "../ComposerModelList";
import { ComposerModelMenuRow } from "../ComposerModelMenuRow";

// The terminal composer's model menu for an agent that hasn't started: the
// models with the agent's own default first, their levels, and what it starts with.
export function SupportModelPanel({
  ref,
  style,
  rowId,
  cli,
  model,
  effort,
  savedModel,
  top,
  rest,
  showMore,
  levels,
  allowed,
  onMouseDown,
  onShowMore,
  onSelectModel,
  onChooseLevel,
}: {
  ref: Ref<HTMLDivElement>;
  style: CSSProperties;
  rowId: string;
  cli: SwitchableCLI;
  model: string;
  effort: string;
  /** The model Settings › Agents has for this agent; null when it isn't the default one. */
  savedModel: string | null;
  top: AIModelOption[];
  rest: AIModelOption[];
  showMore: boolean;
  levels: AIEffortOption[];
  allowed: ReadonlySet<string>;
  onMouseDown: (e: MouseEvent) => void;
  onShowMore: () => void;
  onSelectModel: (model: string) => void;
  onChooseLevel: (effort: string) => void;
}) {
  const level = effort && levels.find((l) => l.value === effort)?.label;
  const summary = [model ? aiModelLabel(cli, model) : "Default model", level].filter(Boolean).join(" · ");

  return (
    <div
      ref={ref}
      style={style}
      role="menu"
      aria-label="Model"
      className="z-[80] flex flex-col overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <ComposerModelCaption label="Model" trailing={agentLabel(cli)} />
      <ComposerModelList
        top={top}
        rest={rest}
        showMore={showMore}
        renderRow={(m) => (
          <ComposerModelMenuRow
            key={m.value || "default"}
            id={`${rowId}-model-${m.value}`}
            label={m.label}
            cursor={model === m.value}
            running={false}
            badge={savedModel === m.value ? "Your default" : undefined}
            onMouseDown={onMouseDown}
            onClick={() => onSelectModel(m.value)}
          />
        )}
        onMouseDown={onMouseDown}
        onShowMore={onShowMore}
      />
      <ComposerLevelSection
        idPrefix={`${rowId}-effort`}
        cli={cli}
        modelName={model ? aiModelLabel(cli, model) : "the default model"}
        levels={levels}
        allowed={allowed}
        effort={effort}
        running={null}
        onMouseDown={onMouseDown}
        onChoose={onChooseLevel}
      />
      <div className="flex min-h-10 shrink-0 items-center gap-2 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2 text-[11px] leading-[15px] text-[var(--text-muted)]">
        <span className="min-w-0 flex-1 truncate">
          Starts with <span className="text-[var(--text-secondary)]">{summary}</span>
        </span>
        <span className="shrink-0 text-[10.5px]">↑↓ model · ←→ level</span>
      </div>
    </div>
  );
}
