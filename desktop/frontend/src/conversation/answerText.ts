import type { ConversationRow } from "./rows";

/** What an answer reads aloud: the reply's pieces as one text, as `ConversationAnswer` shows them. */
export function answerText(text: string, lead?: string[]): string {
  return lead ? [...lead, text].join("\n\n") : text;
}

/** Whether `row`, or a row folded inside it, is the answer that reads aloud as `text`. */
export function holdsAnswer(row: ConversationRow, text: string): boolean {
  if (row.kind === "work") return !row.open && row.work.rows.some((inner) => holdsAnswer(inner, text));
  return (
    row.kind === "item" &&
    row.item.kind === "text" &&
    answerText(row.item.text, row.lead?.map((piece) => piece.text)) === text
  );
}
