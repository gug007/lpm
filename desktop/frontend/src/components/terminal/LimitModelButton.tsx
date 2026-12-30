import { useState } from "react";
import { useModelSwitching } from "../../hooks/modelSwitchLock";
import { continueWithModel } from "../../limitModelSwitch";
import { claudeModelsLeft } from "../../limitModels";
import { ChevronDownIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { LIMIT_BUTTON, LIMIT_PRIMARY } from "./limitButton";

interface LimitModelButtonProps {
  projectName: string;
  terminalId: string;
  // The one that ran out.
  model?: string;
}

/** Carries the conversation on with a Claude model that still has room: the
 *  strongest one left, or another from the menu beside it. */
export function LimitModelButton({ projectName, terminalId, model }: LimitModelButtonProps) {
  const switching = useModelSwitching(terminalId);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [first, ...others] = claudeModelsLeft(model);
  const goOn = (to: typeof first) => void continueWithModel(projectName, terminalId, to);
  return (
    <>
      <button
        type="button"
        disabled={switching}
        title={`Switches this conversation to ${first.label} and continues it`}
        onClick={() => goOn(first)}
        className={LIMIT_PRIMARY}
      >
        {switching ? "Switching model…" : `Switch to ${first.label}`}
      </button>
      <button
        type="button"
        disabled={switching}
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={LIMIT_BUTTON}
      >
        Other model
        <ChevronDownIcon />
      </button>
      {anchor && (
        <ContextMenuShell anchor={anchor} side="top" align="end" onClose={() => setAnchor(null)}>
          <div className="min-w-36">
            {others.map((other) => (
              <ContextMenuItem
                key={other.value}
                label={`Switch to ${other.label}`}
                onClick={() => {
                  setAnchor(null);
                  goOn(other);
                }}
              />
            ))}
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
