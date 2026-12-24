import { ChevronDown, ChevronUp } from "lucide-react";
import { HOTKEYS, resolveHotkey } from "../../hotkeys";
import { formatShortcut, parseShortcut } from "../../shortcutParse";
import { useSettingsStore } from "../../store/settings";

const STEP = { [-1]: { id: "promptPrev", icon: ChevronUp }, [1]: { id: "promptNext", icon: ChevronDown } } as const;

// The way to the prompt before or after, with its keys in the tooltip.
export function ConversationPromptStep({
  by,
  enabled,
  onStep,
}: {
  by: 1 | -1;
  enabled: boolean;
  onStep: (by: 1 | -1) => void;
}) {
  const { id, icon: Icon } = STEP[by];
  const keys = parseShortcut(useSettingsStore((s) => resolveHotkey(s.hotkeys, id)));
  const label = HOTKEYS.find((def) => def.id === id)?.label;
  return (
    <button
      type="button"
      aria-label={label}
      title={keys ? `${label} (${formatShortcut(keys)})` : label}
      disabled={!enabled}
      onClick={() => onStep(by)}
      className="flex size-6 items-center justify-center rounded-md text-[var(--text-secondary)] enabled:hover:bg-[var(--bg-hover)] enabled:hover:text-[var(--text-primary)] disabled:opacity-35"
    >
      <Icon size={14} aria-hidden="true" />
    </button>
  );
}
