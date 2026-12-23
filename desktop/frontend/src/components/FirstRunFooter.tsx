import { Lock } from "lucide-react";
import { MACHINE } from "../machineWords";
import { plural } from "../projectArchive";
import { enterHint } from "../shortcutHints";
import { BTN_PRIMARY_TONE } from "./ui/buttons";

const BUTTON =
  "inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-[13px] py-[7px] text-[12.5px] font-medium disabled:cursor-default disabled:opacity-35";
const PRIMARY = `${BUTTON} border-transparent ${BTN_PRIMARY_TONE}`;
const SECONDARY = `${BUTTON} border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]`;

export type FirstRunBusy = "add" | "start" | null;

interface Props {
  count: number;
  agentLabel?: string;
  busy: FirstRunBusy;
  onAdd: () => void;
  onStart: () => void;
}

export function FirstRunFooter({ count, agentLabel, busy, onAdd, onStart }: Props) {
  const addLabel = count ? `Add ${plural(count, "project")}` : "Add projects";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border)] bg-[var(--bg-primary)] py-2.5 pl-4 pr-3">
      <span className="flex min-w-[150px] flex-1 items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
        <Lock size={12} strokeWidth={2} />
        Read on {MACHINE.thisMachine} only
      </span>
      <div className="ml-auto flex items-center gap-2">
        <button type="button" onClick={onAdd} disabled={!count || !!busy} className={agentLabel ? SECONDARY : PRIMARY}>
          {busy === "add" ? "Adding…" : addLabel}
          {/* Return works from a row, so its key shows once one has focus (the card is `group/suggestions`). */}
          {!agentLabel && !busy && count > 0 && (
            <span className="hidden rounded bg-[color-mix(in_srgb,var(--bg-primary)_18%,transparent)] px-[5px] text-[10.5px] leading-4 group-has-[[role=checkbox]:focus]/suggestions:inline">
              {enterHint({}, "↩")}
            </span>
          )}
        </button>
        {agentLabel && (
          <button type="button" onClick={onStart} disabled={!!busy} className={PRIMARY}>
            {busy === "start" ? "Starting…" : `Start ${agentLabel} here`}
          </button>
        )}
      </div>
    </div>
  );
}
