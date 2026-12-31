import { groupRows } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { usePeerState } from "../../peer/usePeerState";
import { isCleaning, useDisk } from "../../store/disk";
import { PORT_ACTION } from "../ports/portsStyles";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { SettingsMachinePicker } from "../settings/SettingsMachinePicker";

/** Which computer to look at, and looking again. With the top card scrolled away,
 *  also what is selected and the way to clean it. */
export function DiskActions({ past }: { past: boolean }) {
  const disk = useDisk();
  const { state } = usePeerState();
  if (isCleaning(disk)) return null;
  const isPinned = past && disk.checkedAt !== null && !disk.run;
  const selected = isPinned ? groupRows(disk.items, disk.picks).reduce((n, g) => n + g.chosen, 0) : 0;
  return (
    <>
      <SettingsMachinePicker
        className="w-44"
        peers={state.peers.filter((p) => p.connected)}
        value={disk.machine || null}
        onChange={(slug) => void disk.scan(slug ?? "")}
      />
      {selected > 0 && (
        <span className="whitespace-nowrap px-1 text-[12px] text-[var(--text-secondary)]">
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">{formatDisk(selected)}</span> selected
        </span>
      )}
      <button
        type="button"
        onClick={() => void disk.scan()}
        disabled={disk.checkedAt === null && !disk.error}
        className={`${PORT_ACTION} h-8 px-3 disabled:opacity-50`}
      >
        Scan again
      </button>
      {selected > 0 && (
        <button
          type="button"
          onClick={() => disk.ask("ticked")}
          className={`h-8 whitespace-nowrap rounded-md px-3 text-[12px] font-medium ${BTN_PRIMARY_TONE}`}
        >
          Clean up…
        </button>
      )}
    </>
  );
}
