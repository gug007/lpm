import { COMPOSER_TOOL_LABEL, type ComposerToolVariant } from "../composerTools";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { COMPOSER_TOOL_BUTTON_CLASS } from "./composerToolStyles";
import { PaperclipIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { Tooltip } from "./ui/Tooltip";

interface ComposerAttachButtonProps {
  variant?: ComposerToolVariant;
  onClick: () => void;
}

// Opens the system's file dialog; what is picked lands in the prompt.
export function ComposerAttachButton({ variant = "button", onClick }: ComposerAttachButtonProps) {
  const label = COMPOSER_TOOL_LABEL.attach;
  if (variant === "row") return <ContextMenuItem label={label} icon={<PaperclipIcon />} onClick={onClick} />;
  return (
    <Tooltip content={label} delay={COMPOSER_TOOLTIP_DELAY_MS}>
      <button type="button" onClick={onClick} aria-label={label} className={COMPOSER_TOOL_BUTTON_CLASS}>
        <PaperclipIcon />
      </button>
    </Tooltip>
  );
}
