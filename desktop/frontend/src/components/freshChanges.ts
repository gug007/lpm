// "Uncommitted changes" in a prompt that waits to go out: a few words standing
// for the diff as it is by then, with the files left out of it by name. The text
// is what the schedule keeps, so it reads the same wherever the prompt shows.

import type { ChipMatch } from "./composerChips";

const LABEL = "Uncommitted changes";
const WHEN = "read when sent";
const NAMES = "`[^`\\n]+`(?:, `[^`\\n]+`)*";
const FRESH = `${LABEL} \\(${WHEN}(?:, without (${NAMES}))?\\)\\n?`;

export function freshChanges(leftOut: string[] = []): string {
  const without = leftOut.length > 0 ? `, without ${leftOut.map((path) => `\`${path}\``).join(", ")}` : "";
  return `${LABEL} (${WHEN}${without})\n`;
}

export const hasFreshChanges = (text: string): boolean => text.includes(`${LABEL} (${WHEN}`);

export function findFreshChanges(text: string): ChipMatch[] {
  if (!hasFreshChanges(text)) return [];
  return [...text.matchAll(new RegExp(FRESH, "g"))].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    spec: { kind: "diff", label: LABEL, detail: WHEN, source: { leftOut: m[1]?.slice(1, -1).split("`, `") ?? [] } },
  }));
}
