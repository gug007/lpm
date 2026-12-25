import type { MouseEvent } from "react";
import { Tooltip } from "../ui/Tooltip";
import { ServicePortLinks } from "./ServicePortLinks";

interface ServiceTabPortsProps {
  projectName: string;
  paneId: string;
  service: string;
  // The one the config names first, when the service listens on it.
  ports: number[];
  configuredPort?: number;
  // Opens the tab's menu, which lists them all.
  onShowAll: (e: MouseEvent) => void;
}

// A service's tab has room for one port; the rest are a count, so they don't
// push its name out.
export function ServiceTabPorts({
  projectName,
  paneId,
  service,
  ports,
  configuredPort,
  onShowAll,
}: ServiceTabPortsProps) {
  const [first, ...others] = ports;
  if (first === undefined) return null;
  return (
    <>
      <ServicePortLinks
        projectName={projectName}
        ports={[first]}
        service={service}
        paneId={paneId}
        configuredPort={configuredPort}
      />
      {others.length > 0 && (
        <Tooltip content={`Also on ${others.map((port) => `:${port}`).join(" ")}`} side="bottom">
          <span
            role="button"
            aria-label={`Show all ${ports.length} ports of ${service}`}
            onClick={(e) => {
              e.stopPropagation();
              onShowAll(e);
            }}
            className="shrink-0 font-mono text-[10px] font-normal tabular-nums opacity-70 transition-opacity hover:opacity-100"
          >
            +{others.length}
          </span>
        </Tooltip>
      )}
    </>
  );
}
