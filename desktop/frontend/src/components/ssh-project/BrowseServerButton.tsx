import { Folder } from "lucide-react";
import { Tooltip } from "../ui/Tooltip";

// Opens the list of a server's folders. Until there is a server to ask, it
// stays reachable and says what is missing.
export function BrowseServerButton({
  host,
  ready,
  disabled,
  onClick,
}: {
  host: string;
  ready: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const label = ready ? `Browse folders on ${host}` : "Fill in the host and the user to browse its folders";
  return (
    <Tooltip content={label} triggerClassName="flex shrink-0">
      <button
        type="button"
        onClick={() => ready && onClick()}
        disabled={disabled}
        aria-disabled={!ready}
        aria-label={label}
        className="flex w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] disabled:opacity-40 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent"
      >
        <Folder size={15} strokeWidth={1.8} />
      </button>
    </Tooltip>
  );
}
