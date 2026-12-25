import { portInputSchema } from "../../forms/schemas";

// Ports may be entered as a single value or a space/comma-separated list.
function portParts(raw: string): string[] {
  return raw.split(/[\s,]+/).filter(Boolean);
}

const isPort = (part: string) => /^\d+$/.test(part) && portInputSchema.safeParse(part).success;

export function parsePorts(raw: string): number[] {
  return portParts(raw).filter(isPort).map(Number);
}

export const PORT_RULE = "Port must be 1–65535.";

/** Why the port field can't be saved: a part that isn't a port would be left
 *  out of the config without a word. */
export function portsProblem(raw: string): string | null {
  return portParts(raw).every(isPort) ? null : `${PORT_RULE} Type only the number, like 6006.`;
}
