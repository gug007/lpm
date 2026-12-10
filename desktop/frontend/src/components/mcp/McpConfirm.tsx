import type { McpServerRow } from "../../mcpServers";
import { ConfirmDialog } from "../ui/ConfirmDialog";

export type McpConfirmState =
  | { kind: "discard"; then: () => void }
  | { kind: "remove"; row: McpServerRow }
  | { kind: "secret"; keys: string[]; then: () => void };

interface McpConfirmProps {
  confirm: McpConfirmState | null;
  onCancel: () => void;
  onConfirm: (c: McpConfirmState) => void;
}

function title(c: McpConfirmState): string {
  if (c.kind === "discard") return "Discard your changes?";
  if (c.kind === "remove") return `Remove ${c.row.name}?`;
  return "Save a secret in the project's files?";
}

function body(c: McpConfirmState): string {
  if (c.kind === "discard") return "The server you're editing has changes that aren't saved.";
  if (c.kind === "remove") {
    const files = c.row.sources.length === 1 ? "its file" : `the ${c.row.sources.length} files it's in`;
    return `It's taken out of ${files}. Agents already running keep it until they restart.`;
  }
  return `${c.keys.join(", ")} will be written as plain text in the project's files, which are usually committed and shared. Use From your shell ($) to keep it out, or switch on Just for me.`;
}

// What the MCP servers view asks before it drops unsaved changes, removes a
// server, or writes a secret into a file that's usually committed.
export function McpConfirm({ confirm, onCancel, onConfirm }: McpConfirmProps) {
  const label = confirm?.kind === "discard" ? "Discard" : confirm?.kind === "remove" ? "Remove" : "Save anyway";
  return (
    <ConfirmDialog
      open={confirm !== null}
      title={confirm ? title(confirm) : ""}
      body={confirm ? body(confirm) : ""}
      confirmLabel={label}
      variant={confirm?.kind === "secret" ? "default" : "destructive"}
      onCancel={onCancel}
      onConfirm={() => confirm && onConfirm(confirm)}
    />
  );
}
