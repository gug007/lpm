import type { McpServerRow } from "../../mcpServers";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { removeBody, removeTitle } from "./mcpText";

export type McpConfirmState =
  | { kind: "remove"; row: McpServerRow }
  | { kind: "secret"; keys: string[]; answer: (save: boolean) => void };

interface McpConfirmProps {
  confirm: McpConfirmState | null;
  // What this computer calls the connected one the project is on, null for a
  // project here.
  host: string | null;
  onCancel: () => void;
  onConfirm: (c: McpConfirmState) => void;
}

function title(c: McpConfirmState, host: string | null): string {
  if (c.kind === "remove") return removeTitle(c.row, host);
  return "Save a secret in the project's files?";
}

function body(c: McpConfirmState, host: string | null): string {
  if (c.kind === "remove") return removeBody(c.row, host);
  return `${c.keys.join(", ")} will be written as plain text in the project's files, which are usually committed and shared. Use From your shell ($) to keep it out, or switch on Just for me.`;
}

// What the MCP servers view asks before it removes a server, or writes a secret
// into a file that's usually committed.
export function McpConfirm({ confirm, host, onCancel, onConfirm }: McpConfirmProps) {
  const label = confirm?.kind === "remove" ? "Remove" : "Save anyway";
  return (
    <ConfirmDialog
      open={confirm !== null}
      title={confirm ? title(confirm, host) : ""}
      body={confirm ? <span className="break-words">{body(confirm, host)}</span> : ""}
      widthClassName={confirm?.kind === "remove" ? "w-[400px]" : undefined}
      confirmLabel={label}
      variant={confirm?.kind === "secret" ? "default" : "destructive"}
      onCancel={onCancel}
      onConfirm={() => confirm && onConfirm(confirm)}
    />
  );
}
