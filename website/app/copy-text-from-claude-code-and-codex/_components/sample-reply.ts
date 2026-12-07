import type { ChatAgent } from "@/app/claude-code-terminal-ui/_components/session-chat";

export const PROMPT = "the deploy failed, what do I run?";
export const CHECK_COMMAND = "npm run deploy:check";
export const CHECK_ERROR = "Error: 2 migrations have not been applied";

export const COMMAND = "npx prisma migrate deploy && npm run build && npm run start -- --port 3000";
export const LINK = "https://ci.example.com/saas-app/runs/9182736455/jobs/build/logs";

const LEAD =
  "The deploy failed because the database is two migrations behind production. Run this from the project root, then deploy again:";
const TAIL = "The full error is in the build log:";

// What Copy under the reply takes: the words as the chat shows them.
export const PLAIN_TEXT = [LEAD, COMMAND, `${TAIL} ${LINK}`].join("\n\n");

// What Copy as Markdown takes: the reply as the agent wrote it.
export const MARKDOWN = `${LEAD}\n\n\`\`\`bash\n${COMMAND}\n\`\`\`\n\n${TAIL} ${LINK}`;

// Columns of the terminal the reply is drawn in: narrow enough that every
// screen shows each row whole, wide enough to read like a real session.
const COLUMNS = 52;
const INDENT = "  ";

export const MARKER: Record<ChatAgent, string> = { claude: "⏺", codex: "•" };

// Word-wraps the way the CLIs do before the text reaches the terminal, hard
// breaking a word longer than the row, so each row ends in a real line break.
function wrap(text: string, width: number): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(" ")) {
    let rest = word;
    if (row && row.length + 1 + rest.length > width) {
      rows.push(row);
      row = "";
    }
    while (rest.length > width) {
      rows.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    row = row ? `${row} ${rest}` : rest;
  }
  if (row) rows.push(row);
  return rows;
}

export type TerminalRow = { text: string; kind: "marker" | "text" | "code" | "blank" };

// The reply as the terminal holds it: marker, indent and wrap included.
export function terminalReply(agent: ChatAgent): TerminalRow[] {
  const width = COLUMNS - INDENT.length;
  const paragraph = (text: string, kind: "text" | "code", first = false): TerminalRow[] =>
    wrap(text, width).map((row, i) => ({
      text: `${first && i === 0 ? `${MARKER[agent]} ` : INDENT}${row}`,
      kind: first && i === 0 ? "marker" : kind,
    }));
  const blank: TerminalRow = { text: "", kind: "blank" };
  return [
    ...paragraph(LEAD, "text", true),
    blank,
    ...paragraph(COMMAND, "code"),
    blank,
    ...wrap(`${TAIL} ${LINK}`, width).map((row): TerminalRow => ({ text: `${INDENT}${row}`, kind: "text" })),
  ];
}

export const terminalText = (agent: ChatAgent): string =>
  terminalReply(agent)
    .map((row) => row.text)
    .join("\n");
