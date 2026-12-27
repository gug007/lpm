import { count } from "../../count";
import { countLayoutPanes, countLayoutTabs, type SavedLayoutNode } from "../../savedLayouts";
import { deleteLayout, replaceLayoutPanes, setDefaultLayout, useProjectLayouts } from "../../hooks/useSavedLayouts";
import type { ActionInfo } from "../../types";
import { CheckIcon, PencilIcon, PlusIcon, RefreshIcon, TrashIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";
import type { LayoutNaming } from "./LayoutNameModal";
import { LayoutThumb } from "./LayoutThumb";
import { StarterLayoutItems } from "./StarterLayoutItems";

export interface PaneLayoutsProps {
  projectName: string;
  actions: ActionInfo[];
  services: string[];
  // The panes on screen as a layout; null while nothing is open.
  capture: () => SavedLayoutNode | null;
  onOpen: (root: SavedLayoutNode) => void;
}

interface LayoutMenuItemsProps extends PaneLayoutsProps {
  onClose: () => void;
  onName: (naming: LayoutNaming) => void;
}

function summary(root: SavedLayoutNode): string {
  return `${count(countLayoutPanes(root), "pane", "panes")} · ${count(countLayoutTabs(root), "tab", "tabs")}`;
}

/** The rows of the layouts menu: open a saved arrangement of panes and tabs,
 *  save the one on screen, and pick which opens by itself. */
export function LayoutMenuItems({ projectName, actions, services, capture, onOpen, onClose, onName }: LayoutMenuItemsProps) {
  const { layouts, defaultId } = useProjectLayouts(projectName);
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const current = capture();
  const canSave = current !== null && countLayoutTabs(current) > 0;

  return (
    <>
      {layouts.map((layout) => {
        const isDefault = layout.id === defaultId;
        return (
          <ContextMenuSubmenu
            key={layout.id}
            label={
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="truncate">{layout.name}</span>
                {isDefault && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Default</span>}
              </span>
            }
            icon={<LayoutThumb node={layout.root} />}
            onActivate={pick(() => onOpen(layout.root))}
          >
            <ContextMenuItem
              label="Open"
              description={summary(layout.root)}
              icon={<LayoutThumb node={layout.root} />}
              onClick={pick(() => onOpen(layout.root))}
            />
            <ContextMenuItem
              label="Open by default"
              description="When the project has no terminals open"
              icon={isDefault ? <CheckIcon /> : <span className="w-[14px]" />}
              onClick={pick(() => setDefaultLayout(projectName, isDefault ? undefined : layout.id))}
            />
            <ContextMenuSeparator />
            <ContextMenuItem
              label="Replace with current panes"
              icon={<RefreshIcon />}
              disabled={!canSave}
              onClick={pick(() => current && replaceLayoutPanes(projectName, layout, current))}
            />
            <ContextMenuItem
              label="Rename…"
              icon={<PencilIcon />}
              onClick={pick(() => onName({ kind: "rename", layout }))}
            />
            <ContextMenuItem
              label="Delete"
              icon={<TrashIcon />}
              destructive
              onClick={pick(() => deleteLayout(projectName, layout))}
            />
          </ContextMenuSubmenu>
        );
      })}
      {layouts.length > 0 && <ContextMenuSeparator />}
      <StarterLayoutItems
        projectName={projectName}
        actions={actions}
        services={services}
        current={current}
        onOpen={(root) => pick(() => onOpen(root))()}
      />
      <ContextMenuSeparator />
      <ContextMenuItem
        label="Save current layout…"
        description={layouts.length === 0 ? "Opens these panes again in one click" : undefined}
        icon={<PlusIcon />}
        disabled={!canSave}
        title={canSave ? undefined : "Open a terminal first"}
        onClick={pick(() => onName({ kind: "save" }))}
      />
    </>
  );
}
