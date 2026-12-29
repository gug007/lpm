import { ArrowRight } from "lucide-react";
import type { JobAtWork } from "../jobsAtWork";
import { StopIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

interface SidebarJobMenuProps {
  x: number;
  y: number;
  job: JobAtWork;
  onOpen: () => void;
  onStop: () => void;
  onClose: () => void;
}

export function SidebarJobMenu({ x, y, job, onOpen, onStop, onClose }: SidebarJobMenuProps) {
  const close = (act: () => void) => () => {
    act();
    onClose();
  };
  return (
    <ContextMenuShell x={x} y={y} onClose={onClose}>
      <ContextMenuItem
        label={job.state === "needs-you" ? "Answer" : "Open run"}
        icon={<ArrowRight size={13} />}
        onClick={close(onOpen)}
      />
      {job.running && (
        <ContextMenuItem label="Stop" icon={<StopIcon />} disabled={job.stopping} onClick={close(onStop)} />
      )}
    </ContextMenuShell>
  );
}
