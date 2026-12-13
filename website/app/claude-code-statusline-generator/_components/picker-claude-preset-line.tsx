import type { ClaudeOptions } from "./claude-script";
import { PickerMiniLine } from "./picker-mini-line";
import { claudeLine, claudeSeparator } from "./preview-claude-line";
import { SAMPLE_SCENARIO } from "./preview-scenarios";

export function ClaudePresetLine({ items, options }: { items: string[]; options: ClaudeOptions }) {
  return (
    <PickerMiniLine
      line={claudeLine({ ...options, items }, SAMPLE_SCENARIO)}
      separator={claudeSeparator(options)}
    />
  );
}
