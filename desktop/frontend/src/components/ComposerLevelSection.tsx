import { useState, type MouseEvent } from "react";
import { levelBlurb, levelLayout, ultracodeOff } from "../agentModelMenu";
import type { AICLI, AIEffortOption } from "../types";
import { ComposerLevelModeRow as ModeRow } from "./ComposerLevelModeRow";
import { ComposerLevelTrack } from "./ComposerLevelTrack";
import { ComposerModelCaption as Caption } from "./ComposerModelCaption";

// The level half of a composer's model menu: the levels of the model under the
// cursor on a track, what the picked or hovered one does, and the session modes.
export function ComposerLevelSection({
  idPrefix,
  cli,
  modelName,
  levels,
  allowed,
  effort,
  running,
  modeOn,
  modeNote,
  onMouseDown,
  onChoose,
}: {
  idPrefix: string;
  cli: AICLI;
  modelName: string;
  // Every level the menu's models offer, and the ones this model takes.
  levels: AIEffortOption[];
  allowed: ReadonlySet<string>;
  effort: string;
  // The level the session runs; null where nothing runs yet.
  running: string | null;
  // Whether the session mode is on, where that is known apart from the level.
  modeOn?: boolean;
  // Said under a session mode in place of what it does.
  modeNote?: string;
  onMouseDown: (e: MouseEvent) => void;
  onChoose: (effort: string) => void;
}) {
  // A level under the pointer, described in place of the picked one.
  const [hoverEffort, setHoverEffort] = useState<string | null>(null);
  const picked = levels.find((l) => l.value === effort);
  const described = hoverEffort === null ? picked : levels.find((l) => l.value === hoverEffort);
  const previewing = hoverEffort !== null && hoverEffort !== effort;
  const blurb = described ? levelBlurb(cli, described.value) : "";
  const layout = levelLayout(levels);

  return (
    <div className="border-t border-[var(--border)] pb-2">
      <Caption label="Level" trailing={picked?.label} />
      <ComposerLevelTrack
        idPrefix={idPrefix}
        auto={layout.auto}
        steps={layout.steps}
        allowed={allowed}
        cursor={effort}
        hover={hoverEffort}
        running={running}
        onMouseDown={onMouseDown}
        onHover={setHoverEffort}
        onChoose={onChoose}
      />
      {/* Two lines held open, so the panel keeps its height as the
          description changes under the pointer. It describes the cursor's
          level unless a hovered one is marked as a preview. */}
      <p className="mt-2 line-clamp-2 min-h-[32px] px-3 text-[11.5px] leading-4 text-[var(--text-secondary)]">
        {described ? (
          <>
            {previewing && (
              <span className="mr-1.5 rounded bg-[var(--bg-active)] px-1 py-px align-[1px] text-[9px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Preview
              </span>
            )}
            <span className="font-medium text-[var(--text-primary)]">{described.label}</span>
            {blurb && ` — ${blurb}`}
          </>
        ) : (
          <span className="text-[var(--text-muted)]">Pick a level for {modelName}</span>
        )}
      </p>
      {layout.modes.length > 0 && (
        <div className="mt-1.5 border-t border-[var(--border)] pt-1.5">
          {layout.modes.map((mode) => {
            const offered = allowed.has(mode.value);
            const on = offered && (modeOn ?? effort === mode.value);
            return (
              <ModeRow
                key={mode.value}
                id={`${idPrefix}-${mode.value}`}
                label={mode.label}
                description={modeNote ?? (offered ? levelBlurb(cli, mode.value) : `Not available on ${modelName}`)}
                on={on}
                offered={offered}
                onMouseDown={onMouseDown}
                onToggle={() => onChoose(on ? ultracodeOff(running !== null) : mode.value)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
