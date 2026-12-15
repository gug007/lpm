import { createContext, useContext } from "react";

// Inside a run of steps in the compact chat: fold rows draw as plain lines,
// not as rows of a card. Cards of their own (subagents, plans) stay as they are.
export const StepLineContext = createContext(false);

export const useStepLine = () => useContext(StepLineContext);

interface StepTones {
  /** What was done: "Ran". */
  lead: string;
  /** What on. */
  subject: string;
  note: string;
}

const CARD_TONES: StepTones = {
  lead: "text-[var(--text-secondary)]",
  subject: "text-[var(--text-primary)]",
  note: "text-[var(--text-muted)]",
};
// A plain line sits right among the agent's words, so it's a shade quieter than they are.
export const LINE_TONES: StepTones = {
  lead: "text-[var(--text-faint)]",
  subject: "text-[var(--text-muted)]",
  note: "text-[var(--text-faint)]",
};

export const useStepTones = (): StepTones => (useStepLine() ? LINE_TONES : CARD_TONES);
