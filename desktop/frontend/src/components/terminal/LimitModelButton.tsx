import { otherClaudeModel } from "../../aiLimit";
import { useModelSwitching } from "../../hooks/modelSwitchLock";
import { continueWithModel } from "../../limitModelSwitch";
import { LIMIT_PRIMARY } from "./limitButton";

interface LimitModelButtonProps {
  projectName: string;
  terminalId: string;
  // The one that ran out.
  model?: string;
}

/** Carries the conversation on with a Claude model that still has room. */
export function LimitModelButton({ projectName, terminalId, model }: LimitModelButtonProps) {
  const switching = useModelSwitching(terminalId);
  const other = otherClaudeModel(model);
  return (
    <button
      type="button"
      disabled={switching}
      title={`Switches this conversation to ${other.label} and continues it`}
      onClick={() => void continueWithModel(projectName, terminalId, other)}
      className={LIMIT_PRIMARY}
    >
      {switching ? "Switching model…" : `Switch to ${other.label}`}
    </button>
  );
}
