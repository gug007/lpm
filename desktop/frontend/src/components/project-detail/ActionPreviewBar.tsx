import { actionButtonStyle } from "../../actionColors";
import { EmojiLabel } from "../EmojiLabel";
import { ActionSentence } from "./ActionSentence";
import { initialAnswers, resolveCommand } from "./actionInputs";
import { shownOptions, type ActionPreviewProps } from "./ActionPreviewPanel";
import { ShapePreviewButton } from "./ShapePreviewButton";

interface ActionPreviewBarProps extends Omit<ActionPreviewProps, "hoveredHint"> {
  open: boolean;
  onToggle: () => void;
}

export function ActionPreviewBar({
  name,
  emoji,
  color,
  shape,
  options,
  cmd,
  inputs = [],
  promptFor = null,
  open,
  onToggle,
  ...rest
}: ActionPreviewBarProps) {
  const label = <EmojiLabel emoji={emoji} label={name.trim()} />;
  return (
    <div className="flex h-12 shrink-0 items-center gap-3 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-7">
      {name.trim() ? (
        <>
          <span className="max-w-[40%] shrink-0 overflow-hidden rounded-lg">
            <ShapePreviewButton shape={shape} label={label} style={actionButtonStyle(color)} />
          </span>
          <p className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-secondary)]">
            <ActionSentence
              shape={shape}
              label={label}
              display={rest.display}
              runMode={rest.runMode}
              reuse={rest.reuse}
              confirm={rest.confirm}
              cmd={resolveCommand(cmd, inputs, initialAnswers(inputs))}
              optionCount={shownOptions(options).length}
              questionCount={inputs.length}
              promptFor={promptFor}
              menuName={rest.menuName}
            />
          </p>
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-muted)]">Your action appears here.</span>
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        {open ? "Close preview" : "Preview"}
      </button>
    </div>
  );
}
