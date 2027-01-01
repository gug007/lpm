import type { AppTip } from "./appTips";
import { renderSegments } from "./KeyCombo";

export function AppTipText({ tip }: { tip: AppTip }) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap text-[12px] text-[var(--composer-fg-muted)]">
      {renderSegments(tip.segments)}
    </span>
  );
}
