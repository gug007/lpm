import { usePeerState } from "../../peer/usePeerState";
import { isCleaning, useDisk } from "../../store/disk";
import { PORT_ACTION } from "../ports/portsStyles";
import { SettingsMachinePicker } from "../settings/SettingsMachinePicker";

/** Which computer to look at, and looking again. */
export function DiskActions() {
  const disk = useDisk();
  const { state } = usePeerState();
  if (isCleaning(disk)) return null;
  return (
    <>
      <SettingsMachinePicker
        className="w-44"
        peers={state.peers.filter((p) => p.connected)}
        value={disk.machine || null}
        onChange={(slug) => void disk.scan(slug ?? "")}
      />
      <button
        type="button"
        onClick={() => void disk.scan()}
        disabled={disk.checkedAt === null && !disk.error}
        className={`${PORT_ACTION} h-8 px-3 disabled:opacity-50`}
      >
        Scan again
      </button>
    </>
  );
}
