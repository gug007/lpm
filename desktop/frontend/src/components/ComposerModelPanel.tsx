import type { CSSProperties, MouseEvent, Ref } from "react";
import { menuEffect } from "../agentModelMenu";
import { agentLabel } from "../aiLimit";
import { effortLabel, modelLabel, type ModelPick, type SwitchableCLI } from "../agentModelSwitch";
import type { AIEffortOption, AIModelOption } from "../types";
import { ComposerLevelSection } from "./ComposerLevelSection";
import { ComposerModelCaption as Caption } from "./ComposerModelCaption";
import { ComposerModelList } from "./ComposerModelList";
import { ComposerModelMenuRow as Row } from "./ComposerModelMenuRow";

interface ComposerModelPanelProps {
  ref: Ref<HTMLDivElement>;
  style: CSSProperties;
  rowId: string;
  cli: SwitchableCLI;
  pick: ModelPick;
  // The running model's full name when the session reported one ("Opus 5.5").
  name: string;
  // The cursor: the model the level row belongs to, and the level picked for it.
  model: string;
  effort: string;
  top: AIModelOption[];
  rest: AIModelOption[];
  showMore: boolean;
  levels: AIEffortOption[];
  allowed: ReadonlySet<string>;
  onMouseDown: (e: MouseEvent) => void;
  onShowMore: () => void;
  onSelectModel: (model: string) => void;
  onChooseLevel: (effort: string) => void;
  onCommit: () => void;
}

// The composer's model menu as one panel: the models, the levels of the one
// under the cursor on a track beneath them, and what a switch will send.
export function ComposerModelPanel({
  ref,
  style,
  rowId,
  cli,
  pick,
  name,
  model,
  effort,
  top,
  rest,
  showMore,
  levels,
  allowed,
  onMouseDown,
  onShowMore,
  onSelectModel,
  onChooseLevel,
  onCommit,
}: ComposerModelPanelProps) {
  // What committing the cursor sends, said in words; "" when it is what runs.
  const effect = menuEffect(cli, { model, effort }, pick);
  const runningModel = pick.model ? name || modelLabel(cli, pick.model) : "";
  const running = [runningModel, pick.effort ? effortLabel(cli, pick.model, pick.effort) : ""]
    .filter(Boolean)
    .join(" · ");
  const renderRow = (m: AIModelOption) => (
    <Row
      key={m.value}
      id={`${rowId}-model-${m.value}`}
      label={pick.model === m.value ? runningModel : m.label}
      cursor={model === m.value}
      running={pick.model === m.value}
      onMouseDown={onMouseDown}
      onClick={() => onSelectModel(m.value)}
    />
  );

  return (
    <div
      ref={ref}
      style={style}
      role="menu"
      className="z-[80] flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <Caption
        label="Model"
        // Nothing read back yet — a terminal that hasn't drawn its banner or
        // status line, or whose scrollback has outrun both — so say that rather
        // than show unchecked rows that read as "none set".
        note={!pick.model ? "not reported" : undefined}
        trailing={agentLabel(cli)}
      />
      <ComposerModelList
        top={top}
        rest={rest}
        showMore={showMore}
        renderRow={renderRow}
        onMouseDown={onMouseDown}
        onShowMore={onShowMore}
      />

      <ComposerLevelSection
        idPrefix={`${rowId}-effort`}
        cli={cli}
        modelName={modelLabel(cli, model)}
        levels={levels}
        allowed={allowed}
        effort={effort}
        running={model === pick.model ? pick.effort : ""}
        onMouseDown={onMouseDown}
        onChoose={onChooseLevel}
      />

      <div className="flex flex-col gap-1 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2">
        <div className="flex min-h-6 items-center gap-2 text-[11px] leading-[15px]">
          {effect ? (
            <>
              <span className="min-w-0 flex-1 text-[var(--text-secondary)]">{effect}</span>
              <button
                type="button"
                onMouseDown={onMouseDown}
                onClick={onCommit}
                className="h-6 shrink-0 rounded-md bg-[var(--text-primary)] px-2.5 text-[11px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85"
              >
                Switch
              </button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">
                {running ? (
                  <>
                    Running <span className="text-[var(--text-secondary)]">{running}</span>
                  </>
                ) : (
                  "Pick a model, then its level"
                )}
              </span>
              <span className="shrink-0 text-[10.5px] text-[var(--text-muted)]">↑↓ model · ←→ level</span>
            </>
          )}
        </div>
        {cli === "codex" && (
          // Codex's picker is the only way in, and confirming it writes
          // ~/.codex/config.toml — so a pick here moves every later codex
          // session too, not just this terminal. Worth saying out loud.
          <p className="text-[10.5px] leading-[14px] text-[var(--text-muted)]">
            Codex saves this as your default for new sessions too.
          </p>
        )}
      </div>
    </div>
  );
}
