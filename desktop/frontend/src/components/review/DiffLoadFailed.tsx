import { MACHINE } from "../../machineWords";
import { peerSlugOf } from "../../peer/markers";
import { useMachineBack } from "../../peer/useMachineBack";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { loadFailureReason } from "./loadFailure";

interface DiffLoadFailedProps {
  root: string;
  path: string;
  message: string;
  retrying: boolean;
  onRetry: (path: string) => void;
}

/** Where a file's diff would be, when reading it failed. */
export function DiffLoadFailed({ root, path, message, retrying, onRetry }: DiffLoadFailedProps) {
  const { name, ready } = useMachineBack(peerSlugOf(root), () => onRetry(path));
  const reason = ready && loadFailureReason(message, name ?? MACHINE.anotherMachine);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="text-xs font-medium text-[var(--text-secondary)]">Couldn't load this diff</p>
      {reason && (
        <p title={reason} className="line-clamp-3 max-w-full break-words text-[11px] text-[var(--text-muted)]">
          {reason}
        </p>
      )}
      <button
        type="button"
        onClick={() => onRetry(path)}
        disabled={retrying}
        aria-label={`Try again to load ${path}`}
        className={`mt-1 bg-[var(--bg-secondary)] ${BTN_SECONDARY_SM}`}
      >
        {retrying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
