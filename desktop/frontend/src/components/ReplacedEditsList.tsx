import { useReplacedEdits } from "../store/replacedEdits";
import { ReplacedEditsRow } from "./ReplacedEditsRow";

/** The saved edits a message about a synced copy offers back, newest first. */
export function ReplacedEditsList({
  project,
  onPutBack,
}: {
  project: string;
  onPutBack: (id: string, swap: boolean) => void;
}) {
  const entries = useReplacedEdits((s) => s.copies[project]?.entries);
  if (!entries) return null;
  return (
    <div className="flex flex-col gap-2">
      {entries.map((entry) => (
        <ReplacedEditsRow
          key={entry.id}
          entry={entry}
          named={entries.length > 1}
          onPutBack={(swap) => onPutBack(entry.id, swap)}
        />
      ))}
    </div>
  );
}
