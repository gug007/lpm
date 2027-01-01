import { useMemo } from "react";
import { serviceMenuState } from "../../serviceMenuState";
import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";
import { PencilIcon, RefreshIcon, TrashIcon } from "../icons";
import { OpenInBrowserSubmenu } from "../OpenInBrowserSubmenu";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";

interface ServiceContextMenuProps {
  x: number;
  y: number;
  project: ProjectInfo;
  service: string;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
  // Something in it took the user elsewhere, so the Start menu under it goes too.
  onLeave: () => void;
}

// A service's menu in the Start menu: while it runs, what its tab offers comes
// first. Restarting leaves the Start menu open, to show it coming back.
export function ServiceContextMenu({ x, y, project, service, onEdit, onDelete, onClose, onLeave }: ServiceContextMenuProps) {
  const restartService = useAppStore((s) => s.restartService);
  const started = project.running ? project.services.find((s) => s.name === service) : undefined;
  const live = !!serviceMenuState(started)?.live;
  const port = started?.port ?? 0;
  const links = useMemo(() => [{ name: service, port }], [service, port]);
  const leave = (run?: () => void) => () => {
    run?.();
    onClose();
    onLeave();
  };
  return (
    <div data-service-menu>
      <ContextMenuShell x={x} y={y} onClose={onClose}>
        {live && (
          <>
            {!project.isRemote && (
              <OpenInBrowserSubmenu projectName={project.name} running services={links} onClose={leave()} />
            )}
            <ContextMenuItem
              label="Restart service"
              icon={<RefreshIcon />}
              onClick={() => {
                void restartService(project.name, service);
                onClose();
              }}
            />
            <ContextMenuSeparator />
          </>
        )}
        <ContextMenuItem label="Edit service" icon={<PencilIcon />} onClick={leave(onEdit)} />
        <ContextMenuItem destructive label="Delete service" icon={<TrashIcon />} onClick={leave(onDelete)} />
      </ContextMenuShell>
    </div>
  );
}
