import { useEffect, useState, type ReactNode } from "react";
import type { AgentDialog } from "../../agentDialog";
import { stepAsked } from "../../conversation/ask";
import type { AskedSteps } from "../../hooks/useAskedSteps";
import { useStepParts } from "../conversation/useStepParts";

// A conversation slower to read than this, as one on a paired computer can be,
// doesn't hold the question back: it opens with what the screen says.
const HOLD_MS = 400;

interface AskInFullOnceReadProps {
  /** It was asked for; until then it's only read. */
  open: boolean;
  asked: AskedSteps;
  dialog: AgentDialog;
  children: ReactNode;
}

/** Holds the question back until what it asks about is read, so it opens whole
 *  rather than with the screen's words, swapped for the command a moment later. */
export function AskInFullOnceRead({ open, asked, dialog, children }: AskInFullOnceReadProps) {
  const [shown, setShown] = useState(false);
  const step = shown ? undefined : stepAsked(asked.steps, dialog);
  // What it reads is kept, so the card has it from its first frame.
  const { parts, error } = useStepParts(step);
  const settled = asked.read && (!step || parts !== null || error !== null);
  if (open && settled && !shown) setShown(true);
  if (!open && shown) setShown(false);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setShown(true), HOLD_MS);
    return () => clearTimeout(timer);
  }, [open]);

  return open && shown ? children : null;
}
