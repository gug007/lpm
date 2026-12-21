import { LockKeyhole } from "lucide-react";
import { EmptyState } from "../ui/EmptyState";

/** What the page shows when a project's notes can't be opened, so they don't
 *  look like notes that were never written. */
export function NotesUnavailable({ error }: { error: unknown }) {
  return (
    <div className="flex flex-1 items-center justify-center">
      <EmptyState
        icon={<LockKeyhole size={20} strokeWidth={1.8} />}
        title="Can't open your notes"
        body={error instanceof Error ? error.message : String(error)}
      />
    </div>
  );
}
