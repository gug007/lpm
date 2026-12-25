import { copyInUse } from "../copySpaceChoice";
import { useAppStore } from "../store/app";
import { useCopySpaceStore } from "../store/copySpace";
import { HardDriveIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";

/** A project menu's way into the Free space panel, on a project with copies
 *  and on each of its copies: a copy's ticks only itself, the original's every
 *  copy nothing is using. */
export function CopySpaceMenuItem({ projectName, onClose }: { projectName: string; onClose: () => void }) {
  const projects = useAppStore((s) => s.projects);
  const project = projects.find((p) => p.name === projectName);
  if (!project || project.isRemote) return null;
  const original = project.parentName || project.name;
  const copies = projects.filter((p) => p.parentName === original);
  if (copies.length === 0) return null;
  return (
    <ContextMenuItem
      label="Free space…"
      icon={<HardDriveIcon />}
      onClick={() => {
        const { open } = useCopySpaceStore.getState();
        if (project.parentName) open(original, [project.name], project.name);
        else open(original, copies.filter((p) => copyInUse(p) === null).map((p) => p.name));
        onClose();
      }}
    />
  );
}
