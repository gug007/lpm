import { MACHINE } from "../machineWords";
import { FolderIcon } from "./icons";

// In place of a project its computer no longer lists, once that computer is
// connected again and has said so.
export function PeerProjectGone({ name, alias }: { name: string; alias: string }) {
  return (
    <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-active)] text-[var(--text-muted)]">
        <FolderIcon size={22} />
      </div>
      <div>
        <p className="text-sm font-medium text-[var(--text-primary)]">
          {name} isn't on {alias} any more
        </p>
        <p className="mt-0.5 max-w-sm text-pretty text-xs text-[var(--text-muted)]">
          It was removed, archived or renamed there. Nothing changed on {MACHINE.thisMachine}.
        </p>
      </div>
    </div>
  );
}
