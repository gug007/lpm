import type { ServiceInfo, ServiceRestarting } from "./types";

// What lpm is doing about a crashed service set to restart.
export type ServiceRestartState = Pick<ServiceInfo, "restarting" | "gaveUpAfter">;

export function restartStateOf(service: ServiceRestartState): ServiceRestartState {
  return { restarting: service.restarting, gaveUpAfter: service.gaveUpAfter };
}

/** Changes whenever any service's restart state does, for memo keys. */
export function restartStateKey(services: readonly ({ name: string } & ServiceRestartState)[]): string {
  return services
    .map((s) =>
      s.restarting ? `${s.name}:${s.restarting.at}` : s.gaveUpAfter ? `${s.name}:gave-up` : "",
    )
    .join(",");
}

/** "Starting again in 4 s, try 2 of 5". The countdown is held to the wait, as a
 *  paired computer's clock can be off from this one. */
export function restartingText(restarting: ServiceRestarting, now: number): string {
  const left = Math.min(restarting.wait, Math.ceil((restarting.at - now) / 1000));
  const when = left > 0 ? ` in ${left} s` : "";
  return `Starting again${when}, try ${restarting.try} of ${restarting.of}`;
}
