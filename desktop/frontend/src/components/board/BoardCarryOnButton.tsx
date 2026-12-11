import { useEffect, useState } from "react";
import { heldFromAgent } from "../../conversation/heldFromAgent";
import { CARRY_ON } from "../../conversation/notices";
import { toast } from "../../notifications/toast";
import { sendToTerminal, type TerminalTargetInfo } from "../../store/terminalTargets";
import { choiceClass } from "./boardChoice";

// The agent takes the prompt, and the card moves on, well within this.
const SETTLE_MS = 4000;

/** Tells a stopped agent to pick up where it left off. */
export function BoardCarryOnButton({ project, target }: { project: string; target: TerminalTargetInfo }) {
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [sent]);

  const carryOn = () => {
    const provider = target.agent ?? "";
    if (heldFromAgent({ projectName: project, terminalId: target.id, provider, launchCmd: undefined })) return;
    if (sendToTerminal(project, target.id, CARRY_ON)) setSent(true);
    else toast.error("Couldn't send it. Open its chat to try there.");
  };
  return (
    <button
      type="button"
      onClick={carryOn}
      disabled={sent}
      title={`Tells the agent to ${CARRY_ON}`}
      className={choiceClass(true)}
    >
      Try again
    </button>
  );
}
