import type { PageFailure } from "./popupTypes";

const TAIL_LINES = 60;

/** What an agent asked to fix a mini app's page is told: what the page is made
 *  from, and what went wrong with it. */
export function pageFailurePrompt(name: string, { source, command, ended, said }: PageFailure): string {
  const ask = "Find the cause and fix it.";
  const lines = said.trim().split("\n").filter((line, i) => line || i > 0);
  if (!command) {
    const from = source ? ` (\`${source}\`)` : "";
    return `The page of the \`${name}\` mini app in this project${from} couldn't load. ${said.trim()} ${ask}`;
  }
  const failed = `The page of the \`${name}\` mini app in this project couldn't load: its command \`${source}\` ${ended}`;
  if (lines.length === 0) return `${failed}, without printing an error. ${ask}`;
  return [`${failed}. It said:`, "", "```", ...lines.slice(-TAIL_LINES), "```", "", ask].join("\n");
}
