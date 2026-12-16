import { isMac } from "../platform";
import { enterHint } from "../shortcutHints";
import { Combo } from "./KeyCombo";

// Off macOS the keys are spelled out, so the line needs more room.
const ROOM = isMac ? "@min-[19rem]:flex" : "@min-[29rem]:flex";

// What ↵ and ⌥⇧↵ do with a prompt while the agent works, in the space the
// tools leave: shown whole or not at all, so it never crowds a tool out.
export function ComposerMidTurnKeys() {
  return (
    <div className="@container min-w-0 flex-1">
      <div className={`hidden ${ROOM} items-center justify-end gap-3 whitespace-nowrap pr-1 text-[11px] text-[var(--composer-fg-muted)]`}>
        <span className="flex items-center gap-1.5">
          <Combo label={enterHint()} />
          read at its next step
        </span>
        <span className="flex items-center gap-1.5">
          <Combo label={enterHint({ alt: true, shift: true })} />
          send when done
        </span>
      </div>
    </div>
  );
}
