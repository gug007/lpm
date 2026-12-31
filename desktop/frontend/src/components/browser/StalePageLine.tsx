import { Play } from "lucide-react";
import { TEXT_ACTION } from "../ui/buttons";

interface StalePageLineProps {
  /** The server as the project knows it, such as "localhost:3000". */
  server: string;
  service: string | null;
  /** The service runs, and hasn't answered yet. */
  up: boolean;
  onStart: () => void;
  onCancel: () => void;
}

/** Under the toolbar, once the page's service stopped or Reload couldn't reach
 *  its server. */
export function StalePageLine({ server, service, up, onStart, onCancel }: StalePageLineProps) {
  const gone = service === null ? `Nothing is running at ${server}.` : `${service} has stopped.`;
  return (
    <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--bg-secondary)] py-1 pl-3 pr-2 text-xs text-[var(--text-secondary)]">
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-amber)]" />
      <span role="status" className="min-w-0 flex-1 py-0.5">
        {up ? `Waiting for ${service} at ${server}.` : gone} You're still seeing the page
        from before.
      </span>
      {service !== null && (
        <button
          type="button"
          className={`${TEXT_ACTION} shrink-0 !text-[var(--text-primary)]`}
          onClick={up ? onCancel : onStart}
        >
          {up ? (
            "Cancel"
          ) : (
            <>
              <Play size={12} />
              Start {service}
            </>
          )}
        </button>
      )}
    </div>
  );
}
