import { PickerMiniLine } from "./picker-mini-line";
import { CODEX_SEPARATOR, codexLine } from "./preview-codex-line";
import { SAMPLE_SCENARIO } from "./preview-scenarios";

export function CodexPresetLine({ items, useColors }: { items: string[]; useColors: boolean }) {
  return (
    <PickerMiniLine line={codexLine(items, useColors, SAMPLE_SCENARIO)} separator={CODEX_SEPARATOR} />
  );
}
