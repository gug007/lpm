import { DiskPlaces, PeerInvoke } from "../bridge/commands";
import type { DiskPlace } from "./diskItems";
import { stripMarker } from "./peer/markers";

/** What a computer itself knows to look in, without the copies only the page can tell. */
export async function ownPlaces(machine: string): Promise<DiskPlace[]> {
  const places = await (machine ? PeerInvoke(machine, "disk_places", {}) : DiskPlaces());
  return Array.isArray(places) ? (places as DiskPlace[]) : [];
}

export const isKept = (places: DiskPlace[], project: string) =>
  places.some((p) => p.kept && p.id === `project/${stripMarker(project)}`);
