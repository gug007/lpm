import { Braces, FolderSearch, Globe, Pencil, Trash2 } from "lucide-react";
import { revealLabel } from "../../machineWords";
import { everywhereAgents, sourcePath, type McpAgent, type McpServerRow } from "../../mcpServers";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";

export interface McpRowActions {
  open: (row: McpServerRow) => void;
  setOn: (row: McpServerRow, on: boolean, agent?: McpAgent) => void;
  remove: (row: McpServerRow) => void;
  reveal: (path: string) => void;
  copyJson: (row: McpServerRow) => void;
}

interface McpServerMenuProps {
  row: McpServerRow;
  anchor: HTMLElement;
  actions: McpRowActions;
  onClose: () => void;
}

const ICON = 12;

// A server's ⋯ menu: Edit, Remove, Reveal its file, Copy JSON, and the switch
// of an agent that runs it in every project.
export function McpServerMenu({ row, anchor, actions, onClose }: McpServerMenuProps) {
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  const path = sourcePath(row);
  return (
    <ContextMenuShell anchor={anchor} align="end" onClose={onClose}>
      <ContextMenuItem
        icon={<Pencil size={ICON} />}
        label="Edit"
        disabled={!row.editable}
        title={row.editable ? undefined : row.problem?.text}
        onClick={run(() => actions.open(row))}
      />
      {everywhereAgents(row).map((a) => (
        <ContextMenuItem
          key={a.agent}
          icon={<Globe size={ICON} />}
          label={a.on ? "Turn off in Codex, all projects" : "Turn on in Codex, all projects"}
          onClick={run(() => actions.setOn(row, !a.on, a.agent))}
        />
      ))}
      <ContextMenuSeparator />
      {path && (
        <ContextMenuItem icon={<FolderSearch size={ICON} />} label={revealLabel()} onClick={run(() => actions.reveal(path))} />
      )}
      <ContextMenuItem
        icon={<Braces size={ICON} />}
        label="Copy JSON"
        description="Written values become ${NAME}"
        disabled={!row.editable}
        onClick={run(() => actions.copyJson(row))}
      />
      <ContextMenuSeparator />
      <ContextMenuItem icon={<Trash2 size={ICON} />} label="Remove" destructive onClick={run(() => actions.remove(row))} />
    </ContextMenuShell>
  );
}
