import { serviceCrashed, serviceExitShort, serviceExitText } from "../../serviceExit";
import { readyLabel } from "../../serviceReadyState";
import { useServiceLogs } from "../../store/serviceLogs";
import type { ServiceTabInfo } from "../PaneView";
import { ServiceErrorCount } from "./ServiceErrorCount";
import { ServiceReadyBadge } from "./ServiceReadyBadge";
import { ServiceStateDot } from "./ServiceStateDot";

export type HiddenService = Pick<
  ServiceTabInfo,
  | "name"
  | "sessionKey"
  | "ports"
  | "exited"
  | "exitCode"
  | "restarting"
  | "readiness"
  | "waitingFor"
  | "readyError"
>;

// What a service's tab would show, on its row in the list of hidden tabs. Its
// ports have the spot only while there is nothing to say about it.
export function HiddenServiceState({ service }: { service: HiddenService }) {
  const errors = useServiceLogs((s) => s.counts[service.sessionKey]?.errors ?? 0);
  const { exited, restarting } = service;
  if (!exited && errors === 0 && !readyLabel(service)) {
    return <>{(service.ports ?? []).map((port) => `:${port}`).join(" ")}</>;
  }
  const tone = restarting
    ? "text-[var(--accent-amber-text)]"
    : serviceCrashed(service)
      ? "text-[var(--accent-red-text)]"
      : "";
  return (
    <span className="flex items-center gap-1.5">
      {errors > 0 && <ServiceErrorCount errors={errors} />}
      {exited ? (
        <>
          <ServiceStateDot exited exitCode={service.exitCode} restarting={restarting} />
          <span className={`text-[10px] ${tone}`} title={`${service.name} ${serviceExitText(service)}`}>
            {restarting ? "starting again" : serviceExitShort(service)}
          </span>
        </>
      ) : (
        <ServiceReadyBadge
          readiness={service.readiness}
          waitingFor={service.waitingFor}
          readyError={service.readyError}
        />
      )}
    </span>
  );
}
