import type { MouseEvent } from "react";
import { PencilIcon, RefreshIcon, StopIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";
import { FoldRepeatsToggle } from "./FoldRepeatsToggle";
import { ServicePortLinks } from "./ServicePortLinks";
import { ServiceTabPorts } from "./ServiceTabPorts";

interface ServiceColumnActionsProps {
  projectName: string;
  paneId: string;
  name: string;
  sessionKey: string;
  ports: number[];
  configuredPort?: number;
  exited: boolean;
  // Set where the bar is narrow, on a column of the All view: it shows one port
  // and this opens the menu that lists them all.
  onShowPorts?: (e: MouseEvent) => void;
  onRestart: () => void;
  onStop: () => void;
  onEdit?: () => void;
}

const BUTTON =
  "flex items-center rounded p-0.5 text-[var(--terminal-header-text)] transition-colors hover:bg-[var(--terminal-header-hover)] hover:text-[var(--terminal-tab-active)] [&>svg]:h-3 [&>svg]:w-3";

// The right end of a service's bar, on its own pane and on its column in the
// All view: where it listens, and restart/stop/edit without leaving the view.
export function ServiceColumnActions({ projectName, paneId, name, sessionKey, ports, configuredPort, exited, onShowPorts, onRestart, onStop, onEdit }: ServiceColumnActionsProps) {
  return (
    <>
      <FoldRepeatsToggle sessionKey={sessionKey} />
      {!exited && onShowPorts && (
        <span className="terminal-accents mr-1 flex shrink-0 items-center gap-1">
          <ServiceTabPorts
            projectName={projectName}
            paneId={paneId}
            service={name}
            ports={ports}
            configuredPort={configuredPort}
            onShowAll={onShowPorts}
          />
        </span>
      )}
      {!exited && !onShowPorts && ports.length > 0 && (
        <ServicePortLinks
          projectName={projectName}
          ports={ports}
          service={name}
          paneId={paneId}
          configuredPort={configuredPort}
          className="terminal-accents mr-1 font-normal"
        />
      )}
      <Tooltip content={`Restart ${name}`} side="bottom" align="end">
        <button type="button" onClick={onRestart} aria-label={`Restart ${name}`} className={BUTTON}>
          <RefreshIcon />
        </button>
      </Tooltip>
      {!exited && (
        <Tooltip content={`Stop ${name}`} side="bottom" align="end">
          <button type="button" onClick={onStop} aria-label={`Stop ${name}`} className={BUTTON}>
            <StopIcon />
          </button>
        </Tooltip>
      )}
      {onEdit && (
        <Tooltip content={`Edit ${name}`} side="bottom" align="end">
          <button type="button" onClick={onEdit} aria-label={`Edit ${name}`} className={BUTTON}>
            <PencilIcon />
          </button>
        </Tooltip>
      )}
    </>
  );
}
