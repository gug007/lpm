import type { ModelPick } from "../agentModelSwitch";

export interface Said {
  value: string;
  // Epoch millis.
  at: number;
}

// The model and level lpm last switched a Claude session to, each with when.
// Claude's own record can be a turn behind a switch, so time tells them apart.
const switched = new Map<string, Partial<Record<keyof ModelPick, Said>>>();

export function noteClaudeSwitch(terminalId: string, half: keyof ModelPick, value: string): void {
  switched.set(terminalId, { ...switched.get(terminalId), [half]: { value, at: Date.now() } });
}

export function claudeSwitched(terminalId: string, half: keyof ModelPick): Said | undefined {
  return switched.get(terminalId)?.[half];
}
