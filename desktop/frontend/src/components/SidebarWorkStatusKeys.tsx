import { useState } from "react";
import { useWorkStatusKeys } from "../hooks/useWorkStatusKeys";
import { useWorkStatusesStore } from "../store/workStatuses";
import type { ProjectInfo } from "../types";
import { findParentProject, projectDisplayName } from "./ProjectNameDisplay";
import type { useWorkStatusDialogs } from "./useWorkStatusDialogs";
import { WorkStatusMenu } from "./WorkStatusMenu";

interface SidebarWorkStatusKeysProps {
  projects: ProjectInfo[];
  selected: string | null;
  // The row whose context menu is open.
  menuTarget: string | null;
  disabled: boolean;
  dialogs: ReturnType<typeof useWorkStatusDialogs>;
  onCloseContextMenu: () => void;
}

// The row's element while the sidebar shows it, so the menu opens beside it.
function rowOnScreen(name: string): HTMLElement | null {
  const row = document.querySelector<HTMLElement>(`[data-project-row="${CSS.escape(name)}"]`);
  const box = row?.getBoundingClientRect();
  return row && box && box.width > 0 && box.height > 0 ? row : null;
}

/** The sidebar's status keys: the Status menu's own key opens that menu on its
 *  own, and a status's keys set it, on the menu's row or the selected project. */
export function SidebarWorkStatusKeys({
  projects,
  selected,
  menuTarget,
  disabled,
  dialogs,
  onCloseContextMenu,
}: SidebarWorkStatusKeysProps) {
  const custom = useWorkStatusesStore((s) => s.custom);
  const order = useWorkStatusesStore((s) => s.order);
  const [menuFor, setMenuFor] = useState<{ name: string; anchor: HTMLElement | null } | null>(null);
  const known = (name: string) => !disabled && projects.some((p) => p.name === name);

  useWorkStatusKeys({
    target: menuTarget ?? menuFor?.name ?? selected,
    onOpenMenu: (name) => {
      if (!known(name)) return;
      onCloseContextMenu();
      setMenuFor((open) => (open?.name === name ? null : { name, anchor: rowOnScreen(name) }));
    },
    onPick: (name, choice) => {
      if (!known(name)) return;
      onCloseContextMenu();
      setMenuFor(null);
      dialogs.pick(name, choice);
    },
  });

  const project = menuFor ? projects.find((p) => p.name === menuFor.name) : undefined;
  if (!menuFor || !project) return null;
  const close = () => setMenuFor(null);
  return (
    <WorkStatusMenu
      anchor={menuFor.anchor}
      projectLabel={projectDisplayName(project, findParentProject(project, projects))}
      current={project.workStatus}
      custom={custom}
      order={order}
      onPick={(choice) => dialogs.pick(menuFor.name, choice)}
      onAdd={() => dialogs.openAdd(menuFor.name)}
      onEdit={dialogs.openEdit}
      onRemove={dialogs.confirmRemove}
      onReorder={dialogs.reorder}
      onClose={close}
    />
  );
}
