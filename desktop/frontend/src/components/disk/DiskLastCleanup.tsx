import { useEffect, useRef } from "react";
import { dayName, type AutoCleanupStatus } from "../../autoCleanup";
import { DISK_GROUP_NAMES } from "../../diskGroups";
import { formatDisk } from "../../diskItems";
import { useDisk } from "../../store/disk";
import { DiskCleanedRow } from "./DiskCleanedRow";
import { DiskDisclosure } from "./DiskDisclosure";

/** What the last automatic cleanup deleted, where its notice leads. One that
 *  found nothing since then is a line above it. */
export function DiskLastCleanup({ status }: { status: AutoCleanupStatus }) {
  const open = useDisk((s) => s.lastOpen);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const { last, earlier } = status;
  if (!last) return null;
  const when = (cleanup: typeof last) => dayName(cleanup.finished ?? cleanup.started, Date.now());
  const shown = last.cleaned.length > 0 ? last : earlier;
  const nothing = last !== shown && (
    <p className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">Last looked {when(last)}: nothing to clean.</p>
  );
  if (!shown) return nothing;
  const freed = shown.cleaned.reduce((n, item) => n + item.freed, 0);
  return (
    <>
      {nothing}
      <div ref={ref}>
        <DiskDisclosure
          title={`Last cleanup: ${when(shown)}, freed ${formatDisk(freed)}`}
          open={open}
          onToggle={() => useDisk.setState({ lastOpen: !open })}
        >
          {shown.cleaned.map((item, i) => (
            <DiskCleanedRow key={i} name={item.name} kind={DISK_GROUP_NAMES[item.group]} bytes={item.freed} />
          ))}
        </DiskDisclosure>
      </div>
    </>
  );
}
