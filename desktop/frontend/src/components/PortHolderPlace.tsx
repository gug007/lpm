import { uptimeText } from "./ports/portsModel";

// Where a program outside lpm runs and for how long, as on the Ports page:
// "in ~/code/old-blog, up 1 day". Only what is known.
export function PortHolderPlace({ folder, startedAt }: { folder: string; startedAt: number }) {
  const uptime = uptimeText(startedAt, Date.now());
  if (!folder && !uptime) return null;
  return (
    <p className="mt-1 flex text-xs text-[var(--text-muted)]">
      {folder && (
        <>
          <span className="whitespace-pre">in </span>
          {/* Cut at the start: the last folder is what tells it apart. */}
          <span dir="rtl" title={folder} className="min-w-0 truncate font-mono text-[11.5px] text-[var(--text-primary)]">
            <bdi>{folder}</bdi>
          </span>
        </>
      )}
      {uptime && <span className="shrink-0 whitespace-pre">{folder ? `, ${uptime}` : uptime}</span>}
    </p>
  );
}
