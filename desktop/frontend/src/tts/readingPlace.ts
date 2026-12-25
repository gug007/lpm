import type { ReadingOrigin } from "../store/tts";
import { GLOBAL_TERMINALS_KEY } from "../terminals";

/** The project a reading comes from, by name. */
export function readingPlace(projectName: string): string {
  return projectName === GLOBAL_TERMINALS_KEY ? "Terminals" : projectName;
}

/** Whose reply is being read, for the composer of another tab: "Claude in
 *  docs-site", or "Claude" from the same project. Null in the tab it's from. */
export function readingFrom(
  origin: ReadingOrigin | null,
  here: { terminalId: string; projectName: string },
): string | null {
  if (!origin || origin.terminalId === here.terminalId) return null;
  if (origin.projectName === here.projectName) return origin.label;
  return `${origin.label} in ${readingPlace(origin.projectName)}`;
}
