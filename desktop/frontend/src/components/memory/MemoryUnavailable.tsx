import { FolderX, Server } from "lucide-react";
import { BTN_SECONDARY } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";

/** What the page shows when the project's sessions can't be read, so they don't
 *  look like sessions that were never saved. */
export function MemoryUnavailable({
  sshHost,
  error,
  onRetry,
}: {
  // The computer an SSH project is on; empty for one that is here.
  sshHost: string;
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center pb-16">
      {sshHost ? (
        <EmptyState
          icon={<Server size={18} strokeWidth={1.8} />}
          title="Memory isn't available over SSH"
          body={`This project's agents run on ${sshHost}. Sessions they save stay on that computer, and lpm can't read them from here.`}
        />
      ) : (
        <EmptyState
          icon={<FolderX size={18} strokeWidth={1.8} />}
          title="Can't read this project's memory"
          body={error}
        >
          <button type="button" onClick={onRetry} className={`${BTN_SECONDARY} mt-4`}>
            Try again
          </button>
        </EmptyState>
      )}
    </div>
  );
}
