import type { AgentDialog } from "../agentDialog";

const ASKS = /would you like to proceed\?\s*$/i;

/** Whether a question on screen is the one a proposed plan waits on. */
export const asksAboutPlan = (dialog: AgentDialog): boolean =>
  dialog.options.some((option) => option.approves) || ASKS.test(dialog.question);
