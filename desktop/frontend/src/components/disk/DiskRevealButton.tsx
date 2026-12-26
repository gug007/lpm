import { FolderOpen } from "lucide-react";
import { RevealInFinder } from "../../../bridge/commands";
import { revealLabel } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { ICON_ACTION } from "../ui/buttons";

export function DiskRevealButton({ path, name, className = "" }: { path: string; name: string; className?: string }) {
  return (
    <button
      type="button"
      title={revealLabel()}
      aria-label={`${revealLabel()}: ${name}`}
      onClick={() => void RevealInFinder(path).catch(() => toast.error("That folder isn't there any more"))}
      className={`${ICON_ACTION} ${className}`}
    >
      <FolderOpen size={13} />
    </button>
  );
}
