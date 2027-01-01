import { Square, Volume2 } from "lucide-react";

export interface FileReadToggle {
  reading: boolean;
  toggle: () => void;
}

// Reads the open file aloud, or stops. In the viewer's small headers, and where
// its full one runs out of room, it's only its icon.
export function FileReadButton({
  read: { reading, toggle },
  compact = false,
  className,
}: {
  read: FileReadToggle;
  compact?: boolean;
  className: string;
}) {
  const label = reading ? "Stop reading" : "Read aloud";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-reading={reading}
      className={`${className} flex items-center justify-center gap-1.5 data-[reading=true]:bg-[var(--bg-hover)] data-[reading=true]:text-[var(--text-primary)]`}
    >
      <span className="flex h-4 w-4 items-center justify-center">
        {reading ? (
          <Square size={10} fill="currentColor" aria-hidden="true" />
        ) : (
          <Volume2 size={15} aria-hidden="true" />
        )}
      </span>
      {!compact && <span className="hidden min-[1100px]:inline">{label}</span>}
    </button>
  );
}
