import { StopProjectService } from "../bridge/commands";
import { deleteService } from "./serviceConfig";
import { useAppStore } from "./store/app";
import type { ProfileInfo } from "./types";

/** Deletes a service from the config, stopping it first: once the config no
 *  longer has it, nothing in lpm can. One that ended still has its tab. Returns
 *  what puts it back in the config. */
export async function removeService(projectName: string, service: string): Promise<() => Promise<void>> {
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  if (project?.running && project.services.some((s) => s.name === service)) {
    try {
      await StopProjectService(projectName, service);
    } catch (err) {
      throw new Error(`Couldn't stop ${service}, so it wasn't deleted: ${err}`);
    }
  }
  return deleteService(projectName, service);
}

/** What a service's removal does to the profiles that list it. */
export function profilesWithout(profiles: readonly ProfileInfo[], service: string) {
  const listing = profiles.filter((p) => p.services.includes(service));
  const emptied = listing.filter((p) => p.services.every((s) => s === service));
  return {
    shortened: listing.filter((p) => !emptied.includes(p)).map((p) => p.name),
    emptied: emptied.map((p) => p.name),
  };
}
