import type { HistoryMessage } from "../../store/messageHistory";

const key = ({ text, images }: HistoryMessage) => JSON.stringify([text, Object.entries(images).sort()]);

// Each computer lists a prompt once, however often it was sent there. One sent
// on several is one row too, where it was last sent, made of those `parts`.
export function foldRepeats(rows: HistoryMessage[]): HistoryMessage[] {
  if (!rows.some((row) => row.machine)) return rows;
  const at = new Map<string, number>();
  const folded: HistoryMessage[] = [];
  for (const row of rows) {
    const first = row.isDraft ? undefined : at.get(key(row));
    if (first === undefined) {
      if (!row.isDraft) at.set(key(row), folded.length);
      folded.push(row);
      continue;
    }
    const into = folded[first];
    folded[first] = {
      ...into,
      sends: (into.sends ?? 1) + (row.sends ?? 1),
      favorite: into.favorite || row.favorite,
      folderId: into.folderId ?? row.folderId,
      parts: [...(into.parts ?? [into]), row],
    };
  }
  return folded;
}
