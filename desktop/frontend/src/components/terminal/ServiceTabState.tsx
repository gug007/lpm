import type { MouseEvent } from "react";
import type { ServiceTabInfo } from "../PaneView";
import { ServiceErrorBadge } from "./ServiceErrorBadge";
import { ServiceReadyBadge } from "./ServiceReadyBadge";
import { ServiceStateDot } from "./ServiceStateDot";
import { ServiceTabPorts } from "./ServiceTabPorts";

interface ServiceTabStateProps {
  service: ServiceTabInfo;
  projectName: string;
  paneId: string;
  onShowErrors: () => void;
  onOpenMenu: (e: MouseEvent) => void;
}

// After a service's name on its tab: its errors, what its ready checks say, and
// how it ended or where it listens.
export function ServiceTabState({ service, projectName, paneId, onShowErrors, onOpenMenu }: ServiceTabStateProps) {
  return (
    <span className="terminal-accents contents">
      <ServiceErrorBadge sessionKey={service.sessionKey} onShow={onShowErrors} />
      <ServiceReadyBadge
        readiness={service.readiness}
        waitingFor={service.waitingFor}
        readyError={service.readyError}
      />
      {service.exited ? (
        <ServiceStateDot exited exitCode={service.exitCode} restarting={service.restarting} />
      ) : (
        <ServiceTabPorts
          projectName={projectName}
          paneId={paneId}
          service={service.name}
          ports={service.ports ?? []}
          configuredPort={service.configuredPort}
          onShowAll={onOpenMenu}
        />
      )}
    </span>
  );
}
