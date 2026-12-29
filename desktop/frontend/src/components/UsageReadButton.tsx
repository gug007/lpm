import { LoaderCircle, RefreshCw } from "lucide-react";

export interface UsageReader {
  busy: boolean;
  error?: string;
  onRead: () => void;
}

const SMALL =
  "-my-1 h-[22px] border border-[var(--border)] px-2 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]";
const LARGE = "h-7 bg-[var(--text-primary)] px-2.5 text-xs text-[var(--bg-primary)] hover:opacity-85";

/** Asks a Claude account for a fresh reading: small beside the age of one that
 *  is getting old, large in place of the numbers of one that is. */
export function UsageReadButton({ reader, large = false }: { reader: UsageReader; large?: boolean }) {
  const Icon = reader.busy ? LoaderCircle : RefreshCw;
  return (
    <button
      type="button"
      onClick={reader.onRead}
      disabled={reader.busy}
      title={large ? undefined : "Asks Claude for one short reply, as it reports usage only when it replies"}
      className={`flex shrink-0 items-center gap-1.5 rounded-md font-medium transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-60 ${large ? LARGE : SMALL}`}
    >
      <Icon size={large ? 12 : 11} className={reader.busy ? "animate-spin" : ""} />
      {reader.busy ? "Reading…" : "Read it now"}
    </button>
  );
}
