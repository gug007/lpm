import type { StartItem } from "../../types";
import { BarButton } from "../BarButton";

interface StartCheckRowProps {
  item: StartItem;
  busy: boolean;
  onFix: () => void;
}

// One thing a start is missing: what was found, and the button that sorts it
// out with the command it runs.
export function StartCheckRow({ item, busy, onFix }: StartCheckRowProps) {
  return (
    <li className="flex items-center gap-2.5">
      <p className="min-w-0 flex-1 select-text leading-[18px]">
        <span className="mr-1.5 font-medium text-[var(--text-primary)]">{item.title}</span>{" "}
        <span className="text-[var(--text-muted)]">
          {item.started ? "Started in a tab. This goes away once it's done." : item.detail}
        </span>
      </p>
      {item.command && (
        <span className="max-w-[40%] truncate font-mono text-[11px] text-[var(--text-muted)]">{item.command}</span>
      )}
      {item.action && (
        <BarButton strong disabled={busy} onClick={onFix}>
          {item.started ? "Run again" : item.action}
        </BarButton>
      )}
    </li>
  );
}
