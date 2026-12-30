import { StatusChip } from "../ui/StatusChip";

/** On a copy's notes, whose they are. */
export function SharedNotesChip({ sharedWith }: { sharedWith: string }) {
  return (
    <span
      title={`Copies share the notes of ${sharedWith}, so a note written in one is there in all`}
      className="flex min-w-0"
    >
      <StatusChip className="min-w-0 !shrink">
        <span className="truncate">Shared with {sharedWith}</span>
      </StatusChip>
    </span>
  );
}
