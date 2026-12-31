import { MACHINE as M } from "../../machineWords";

export function SyncConflictBadge() {
  return (
    <span
      title={`Changed on both ${M.plural} — one version is kept, with a backup of the other.`}
      className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
      style={{
        color: "var(--accent-amber)",
        backgroundColor: "color-mix(in srgb, var(--accent-amber) 14%, transparent)",
      }}
    >
      Both changed
    </span>
  );
}
