// What an agent's three alerts are called, in the order they're listed: the
// rows of Settings' Alerts table, the sounds under it, and what search finds.
export const AGENT_ALERT_NAMES = {
  agentWaiting: "Agent needs you",
  agentDone: "Agent finished",
  agentError: "Agent hit a problem",
} as const;
