import type { NearbyMac } from "../../peer/nearbyMacs";

// The one button of a computer found on this network: ask it, ask it again, or
// stop asking.
export function NearbyAction({
  mac,
  name,
  askingName,
  onConnect,
  onCancel,
}: {
  mac: NearbyMac;
  name: string;
  // Who is being asked now, since only one can be at a time.
  askingName: string;
  onConnect: () => void;
  onCancel: () => void;
}) {
  if (mac.waiting) {
    return (
      <button
        type="button"
        onClick={onCancel}
        aria-label={`Cancel the request to ${name}`}
        className="shrink-0 rounded-md px-2.5 py-1 text-xs text-[var(--text-muted)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
      >
        Cancel
      </button>
    );
  }
  const label = mac.error ? "Try again" : "Connect";
  return (
    <button
      type="button"
      onClick={onConnect}
      disabled={!!askingName}
      title={askingName ? `Waiting for ${askingName} to answer first` : undefined}
      aria-label={mac.error ? `Try again with ${name}` : `Connect to ${name}`}
      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary)] outline-none transition-colors hover:bg-[var(--bg-active)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] disabled:opacity-40"
    >
      {label}
    </button>
  );
}
