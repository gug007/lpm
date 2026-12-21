import { useEffect, useState, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import { toast } from "../../notifications/toast";
import {
  AddPortForward,
  ClearPortSuggestions,
  DismissPortSuggestion,
  RemovePortForward,
} from "../../../bridge/commands";
import type { main } from "../../../bridge/models";
import { openPortInLpm } from "../../portLinks";
import { useOverlay } from "../../store/overlay";
import { openPortsView } from "../ports/portsActions";
import { PlusIcon, XIcon } from "../icons";
import { forwardPortAndOpen } from "./forwardPort";
import { LocalPortField } from "./LocalPortField";

interface PortsPopoverProps {
  panelRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
  projectName: string;
  forwards: main.PortForward[];
  suggestions: number[];
  onClose: () => void;
}

const isValidPort = (n: number) => Number.isFinite(n) && n > 0 && n <= 65535;

// One row across the popover can be in edit mode at a time.
type EditTarget =
  | { kind: "forward"; localPort: number; remotePort: number }
  | { kind: "suggestion"; remotePort: number };

export function PortsPopover({
  panelRef,
  style,
  projectName,
  forwards,
  suggestions,
  onClose,
}: PortsPopoverProps) {
  useOverlay();
  const [remoteInput, setRemoteInput] = useState("");
  const [localInput, setLocalInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editValue, setEditValue] = useState("");
  // Per-suggestion override of the local port. Defaults to the remote
  // port (auto-mirror) until the user edits the inline input.
  const [suggestionLocal, setSuggestionLocal] = useState<Record<number, string>>({});

  // Drop overrides for ports that are no longer suggested so the map
  // doesn't grow over a long session.
  useEffect(() => {
    setSuggestionLocal((prev) => {
      const live = new Set(suggestions);
      let changed = false;
      const next: Record<number, string> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (live.has(Number(key))) {
          next[Number(key)] = value;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [suggestions]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const remote = parseInt(remoteInput, 10);
    if (!isValidPort(remote)) {
      toast.error("Remote port must be between 1 and 65535");
      return;
    }
    const local = localInput.trim() === "" ? 0 : parseInt(localInput, 10);
    if (local !== 0 && !isValidPort(local)) {
      toast.error("Local port must be between 1 and 65535");
      return;
    }
    setAdding(true);
    try {
      const pf = await AddPortForward(projectName, remote, local);
      setRemoteInput("");
      setLocalInput("");
      toast.success(`Forwarded :${pf.remotePort} → localhost:${pf.localPort}`);
    } catch (err) {
      toast.error(`Forward :${remote}: ${err}`);
    } finally {
      setAdding(false);
    }
  };

  const stop = async (localPort: number, remotePort: number) => {
    try {
      await RemovePortForward(projectName, localPort);
      toast.success(`Stopped forward :${remotePort}`);
    } catch (err) {
      toast.error(`Stop :${remotePort}: ${err}`);
    }
  };

  const dismiss = (request: Promise<unknown>) => {
    request.catch((err) => toast.error(`Couldn't dismiss the suggestion: ${err}`));
  };

  const acceptSuggestion = (remotePort: number, localStr: string) => {
    const parsed = parseInt(localStr, 10);
    forwardPortAndOpen(projectName, remotePort, isValidPort(parsed) ? parsed : 0);
  };

  const remap = async (remotePort: number, oldLocalPort: number, newLocalStr: string) => {
    const newLocal = parseInt(newLocalStr, 10);
    if (!isValidPort(newLocal) || newLocal === oldLocalPort) {
      return;
    }
    try {
      await RemovePortForward(projectName, oldLocalPort);
    } catch (err) {
      toast.error(`Remap :${remotePort}: ${err}`);
      return;
    }
    try {
      const pf = await AddPortForward(projectName, remotePort, newLocal);
      toast.success(`Remapped :${remotePort} → localhost:${pf.localPort}`);
    } catch (err) {
      const kept = await AddPortForward(projectName, remotePort, oldLocalPort).then(
        () => ` Still on localhost:${oldLocalPort}.`,
        () => "",
      );
      toast.error(`Remap :${remotePort}: ${err}.${kept}`);
    }
  };

  const startEdit = (target: EditTarget, initial: string) => {
    setEditing(target);
    setEditValue(initial);
  };

  const cancelEdit = () => setEditing(null);

  const commitEdit = () => {
    const target = editing;
    if (!target) return;
    setEditing(null);
    if (target.kind === "forward") {
      void remap(target.remotePort, target.localPort, editValue);
    } else {
      setSuggestionLocal((prev) => ({ ...prev, [target.remotePort]: editValue }));
      acceptSuggestion(target.remotePort, editValue);
    }
  };

  const showEmptyState = forwards.length === 0 && suggestions.length === 0;

  return createPortal(
    <div
      ref={panelRef}
      data-row-menu="off"
      className="z-50 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
      style={{ ...style, "--app-draggable": "no-drag" } as CSSProperties}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
        <span className="text-xs font-medium text-[var(--text-primary)]">Forwarded ports</span>
        <button
          onClick={onClose}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <XIcon />
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="border-b border-[var(--border)] py-1">
          <div className="flex items-center justify-between px-3 pt-1 pb-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Detected on remote
            </span>
            <button
              onClick={() => dismiss(ClearPortSuggestions(projectName))}
              className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Clear all
            </button>
          </div>
          <ul>
            {suggestions.map((port) => {
              const localStr = suggestionLocal[port] ?? String(port);
              const isEditing = editing?.kind === "suggestion" && editing.remotePort === port;
              return (
                <li
                  key={port}
                  className="group flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                >
                  <span className="font-mono text-[var(--text-muted)]">remote :{port}</span>
                  <span className="text-[var(--text-muted)]">→</span>
                  <LocalPortField
                    editing={isEditing}
                    value={isEditing ? editValue : localStr}
                    onChange={setEditValue}
                    displayLabel={`localhost:${localStr}`}
                    onDisplayClick={() => acceptSuggestion(port, suggestionLocal[port] ?? "")}
                    onEdit={() => startEdit({ kind: "suggestion", remotePort: port }, localStr)}
                    onCommit={commitEdit}
                    onCancel={cancelEdit}
                  />
                  <button
                    onClick={() => dismiss(DismissPortSuggestion(projectName, port))}
                    className="rounded px-1.5 py-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                    aria-label={`Dismiss ${port}`}
                  >
                    Dismiss
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showEmptyState && (
        <div className="px-3 py-3 text-xs text-[var(--text-muted)]">
          No active forwards. Add a remote port below to expose it on localhost.
        </div>
      )}

      {forwards.length > 0 && (
        <ul className="max-h-64 overflow-auto py-1">
          {forwards.map((f) => {
            const url = `http://localhost:${f.localPort}`;
            const isEditing =
              editing?.kind === "forward" && editing.localPort === f.localPort;
            return (
              <li
                key={f.localPort}
                className="group flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
              >
                <span className="font-mono text-[var(--text-muted)]">remote :{f.remotePort}</span>
                <span className="text-[var(--text-muted)]">→</span>
                <LocalPortField
                  editing={isEditing}
                  value={isEditing ? editValue : String(f.localPort)}
                  onChange={setEditValue}
                  displayLabel={url}
                  onDisplayClick={() => openPortInLpm(projectName, f.localPort)}
                  onEdit={() =>
                    startEdit(
                      { kind: "forward", localPort: f.localPort, remotePort: f.remotePort },
                      String(f.localPort),
                    )
                  }
                  onCommit={commitEdit}
                  onCancel={cancelEdit}
                />
                <button
                  onClick={() => stop(f.localPort, f.remotePort)}
                  className="rounded px-1.5 py-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                  aria-label={`Stop forward ${f.remotePort}`}
                >
                  Stop
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-[var(--border)] px-3 py-2">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={65535}
          value={remoteInput}
          onChange={(e) => setRemoteInput(e.target.value)}
          placeholder="Remote"
          className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg-sidebar)] px-2 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
          disabled={adding}
        />
        <span className="text-[var(--text-muted)]">→</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={65535}
          value={localInput}
          onChange={(e) => setLocalInput(e.target.value)}
          placeholder="Local (auto)"
          className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg-sidebar)] px-2 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
          disabled={adding}
        />
        <button
          type="submit"
          disabled={adding || !remoteInput}
          className="flex items-center gap-1 rounded-md bg-[var(--text-primary)] px-2 py-1 text-xs font-medium text-[var(--bg-primary)] transition-opacity disabled:opacity-40 hover:opacity-85"
        >
          <PlusIcon />
          Forward
        </button>
      </form>
      <button
        onClick={() => {
          onClose();
          openPortsView();
        }}
        className="flex w-full items-center justify-between border-t border-[var(--border)] px-3 py-2 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        All ports
        <span aria-hidden>→</span>
      </button>
    </div>,
    document.body,
  );
}
