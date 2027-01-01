import { useState } from "react";
import { leafKey, parentPath, parsePath } from "../../actionIds";
import type { StructuralOp } from "../../actionsGesture";
import { findActionByPath } from "../../actionTree";
import { deletedNotice } from "../../deletedNotice";
import type { OpenOptionMenu } from "../../hooks/useOptionMenu";
import { toast } from "../../notifications/toast";
import { deleteOption } from "../../optionConfig";
import type { ActionInfo, ActionsLayout, ProjectInfo } from "../../types";
import { groupOf, listOf } from "../actionsDndLayout";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { OptionContextMenu } from "./OptionContextMenu";

interface OptionMenusProps {
  // The one that's open.
  menu: OpenOptionMenu | null;
  onClose: () => void;
  project: ProjectInfo;
  layout: ActionsLayout;
  onStructural: (op: StructuralOp) => void;
  onEdit: (option: ActionInfo) => void;
  onChanged: () => void;
}

const nameOf = (action: ActionInfo | null | undefined) => action?.label || leafKey(action?.name ?? "");

// What an option takes from its button is left to the button: saving the form
// would otherwise write it into the option as its own.
function ownFields(option: ActionInfo, menu: ActionInfo | null): ActionInfo {
  if (!menu) return option;
  return {
    ...option,
    cwd: option.cwd === menu.cwd ? "" : option.cwd,
    portConflict: option.portConflict === menu.portConflict ? undefined : option.portConflict,
    menuType: menu.type,
  };
}

// The menu of an option in one of the project's button menus, and what it does.
export function OptionMenus({ menu, onClose, project, layout, onStructural, onEdit, onChanged }: OptionMenusProps) {
  const [deleting, setDeleting] = useState<ActionInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const option = menu ? findActionByPath(project.actions ?? [], menu.path) : null;
  const menuOf = (path: string) => findActionByPath(project.actions ?? [], parentPath(path) ?? "") ?? null;

  const makeButton = (path: string) => {
    const button = parsePath(path)[0];
    const group = groupOf(layout, button) ?? undefined;
    onStructural({
      kind: "extractToTop",
      parent: parentPath(path) ?? button,
      child: leafKey(path),
      group,
      index: group && (listOf(layout, group) as string[]).indexOf(button) + 1,
    });
  };

  const deletingMenu = deleting && menuOf(deleting.name);
  const isLast = deletingMenu?.children?.length === 1;
  const aftermath = !isLast
    ? "Its other options stay."
    : deletingMenu.cmd
      ? `It's the last one, so ${nameOf(deletingMenu)} becomes a plain button.`
      : `It's the last one, so the ${nameOf(deletingMenu)} button goes too.`;

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      deletedNotice(nameOf(deleting), await deleteOption(project.name, deleting.name, deleting.repoWaits));
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(`Couldn't delete ${nameOf(deleting)}`, { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {menu && option && (
        <OptionContextMenu
          x={menu.x}
          y={menu.y}
          label={nameOf(option)}
          onEdit={() => onEdit(ownFields(option, menuOf(option.name)))}
          onMakeButton={() => makeButton(option.name)}
          onDelete={() => setDeleting(option)}
          onClose={onClose}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${nameOf(deleting)}”?`}
        body={
          <>
            Remove <span className="font-medium text-[var(--text-primary)]">{nameOf(deleting)}</span> from the{" "}
            {nameOf(deletingMenu)} menu. {aftermath}
          </>
        }
        confirmLabel="Delete"
        variant="destructive"
        disabled={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
