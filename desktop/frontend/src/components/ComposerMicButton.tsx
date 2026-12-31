import { type MouseEvent, type RefObject } from "react";
import { useVoiceDictation } from "../hooks/useVoiceDictation";
import { useDictateShortcut } from "../hooks/useDictateShortcut";
import type { ComposerToolVariant } from "../composerTools";
import { MicIcon, StopIcon } from "./icons";
import { DictationSpinner } from "./dictation/DictationSpinner";
import { VoiceToTextInstallModal } from "./VoiceToTextInstallModal";
import { ICON_ACTION } from "./ui/buttons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { Tooltip } from "./ui/Tooltip";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { sendGlow } from "./composerSendStyles";

interface ComposerMicButtonProps {
  // The field this mic dictates into, whatever has focus when it's pressed.
  into?: RefObject<HTMLElement | null>;
  disabled?: boolean;
  variant?: ComposerToolVariant;
  // Outside a composer it takes the app's own colours.
  tone?: "composer" | "app";
  // Row only: the menu holding the row, told to fold away once dictation starts.
  onPick?: () => void;
}

export function ComposerMicButton({ into, disabled, variant = "button", tone = "composer", onPick }: ComposerMicButtonProps) {
  const { toggle, phase, active, installOpen, setInstallOpen, startAfterInstall } = useVoiceDictation();
  const { label: shortcutLabel } = useDictateShortcut();
  const label =
    phase === "recording"
      ? "Stop and insert"
      : phase === "transcribing"
        ? "Transcribing…"
        : active
          ? "Cancel dictation"
          : "Dictate";
  // Mid-take it turns red and says what a press does now: stop, or nothing
  // while the words are transcribed.
  const icon = !active ? <MicIcon /> : phase === "transcribing" ? <DictationSpinner /> : <StopIcon />;

  // Don't pull focus off the composer editor, so the dictated text pastes there.
  const keepEditorFocus = (e: MouseEvent) => e.preventDefault();
  const buttonProps = {
    type: "button" as const,
    onMouseDown: keepEditorFocus,
    onClick: () => void toggle(into?.current),
    disabled,
    "aria-label": label,
    "aria-pressed": active,
  };

  return (
    <>
      {variant === "row" ? (
        <ContextMenuItem
          label={label}
          icon={<MicIcon size={13} />}
          onMouseDown={keepEditorFocus}
          onClick={() => {
            onPick?.();
            void toggle(into?.current);
          }}
          disabled={disabled}
        />
      ) : (
        <Tooltip
          content={!active && shortcutLabel ? `${label}  ·  ${shortcutLabel}` : label}
          delay={COMPOSER_TOOLTIP_DELAY_MS}
        >
          <button
            {...buttonProps}
            style={active ? sendGlow(false, "var(--accent-red)") : undefined}
            className={
              active || tone === "composer"
                ? `flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition disabled:pointer-events-none disabled:opacity-40 ${
                    active
                      ? "bg-[var(--accent-red)] text-[var(--bg-primary)] hover:brightness-95 active:brightness-90"
                      : "text-[var(--composer-fg-muted)] hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]"
                  }`
                : ICON_ACTION
            }
          >
            {icon}
          </button>
        </Tooltip>
      )}
      <VoiceToTextInstallModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        onInstalled={() => void startAfterInstall()}
      />
    </>
  );
}
