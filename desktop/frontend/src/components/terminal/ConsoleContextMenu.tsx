import type { Terminal } from "@xterm/xterm";
import type { SerializeAddon } from "@xterm/addon-serialize";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { OutputLinkItems, type OutputLinkItemsProps } from "./OutputLinkItems";
import { copyTerminalSelection } from "./copySelection";
import { copyConsole, copyLastOutput, saveConsole, type ConsoleFilter } from "./consoleActions";
import { chordLabel } from "../../keys";
import { isMac } from "../../platform";

interface ConsoleContextMenuProps {
  x: number;
  y: number;
  term: Terminal;
  serialize: SerializeAddon | null;
  canPaste: boolean;
  filter?: ConsoleFilter | null;
  // The running app holds the selection (mouse-owning TUIs); Copy asks it to
  // copy instead of reading the terminal's own (empty) selection.
  appCopyAvailable?: boolean;
  onAppCopy?: () => void;
  onClear: () => void;
  onPaste?: () => void;
  // Puts the selection in the terminal's input as a quote; absent where the
  // terminal has no input.
  onQuote?: (term: Terminal) => void;
  // The link the menu was opened on.
  link?: Omit<OutputLinkItemsProps, "onClose"> | null;
  // The last command its shell finished, whose output can be copied alone.
  lastCommand?: string;
  onClose: () => void;
}

export function ConsoleContextMenu({
  x,
  y,
  term,
  serialize,
  canPaste,
  filter,
  appCopyAvailable,
  onAppCopy,
  onClear,
  onPaste,
  onQuote,
  link,
  lastCommand,
  onClose,
}: ConsoleContextMenuProps) {
  const hasSelection = term.hasSelection();
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <ContextMenuShell x={x} y={y} onClose={onClose}>
      {link && (
        <>
          <OutputLinkItems {...link} onClose={onClose} />
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem
        label="Copy"
        shortcut={chordLabel({ key: "c", meta: true })}
        disabled={!hasSelection && !appCopyAvailable}
        onClick={run(() => {
          if (hasSelection) copyTerminalSelection(term, serialize);
          else onAppCopy?.();
        })}
      />
      {onQuote && <ContextMenuItem label="Quote in prompt" disabled={!hasSelection} onClick={run(() => onQuote(term))} />}
      {canPaste && onPaste && (
        <ContextMenuItem label="Paste" shortcut={chordLabel({ key: "v", meta: true })} onClick={run(onPaste)} />
      )}
      <ContextMenuItem
        label="Select All"
        shortcut={chordLabel({ key: "a", meta: true })}
        onClick={run(() => term.selectAll())}
      />
      <div className="my-1 h-px bg-[var(--border)]" />
      <ContextMenuItem
        label="Clear console"
        shortcut={isMac ? "⌃L" : "Ctrl+L"}
        onClick={run(onClear)}
      />
      <div className="my-1 h-px bg-[var(--border)]" />
      {lastCommand && (
        <ContextMenuItem
          label={
            <span className="flex items-baseline gap-4">
              <span className="shrink-0">Copy last output</span>
              <span className="ml-auto max-w-40 truncate font-mono text-[10px] text-[var(--text-muted)]">{lastCommand}</span>
            </span>
          }
          title={lastCommand}
          onClick={run(() => void copyLastOutput(term))}
        />
      )}
      <ContextMenuItem
        label="Copy console"
        onClick={run(() => void copyConsole(term, filter))}
      />
      <ContextMenuItem
        label="Save as..."
        onClick={run(() => void saveConsole(term, filter))}
      />
    </ContextMenuShell>
  );
}
