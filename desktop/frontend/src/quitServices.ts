import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { count } from "./count";
import { joinWords } from "./jobsScheduleRules";
import { isPeerName } from "./peer/markers";
import { liveServices, restartingServicesOf } from "./serviceExit";
import type { ProjectInfo } from "./types";

export interface ServicesPlace {
  /** What the project is called. */
  name: string;
  services: string[];
}

/** More than these are counted, not named. */
const NAMED = 3;

/** The services running on this computer, which go on with lpm closed. A paired
 *  machine's are its own. */
export function runningServices(projects: ProjectInfo[]): ServicesPlace[] {
  return projects.flatMap((project) => {
    if (isPeerName(project.name)) return [];
    const services = [...liveServices(project), ...restartingServicesOf(project)].map((s) => s.name);
    return services.length > 0 ? [{ name: displayNameForProjectName(project.name, projects), services }] : [];
  });
}

const total = (places: ServicesPlace[]) => places.reduce((sum, place) => sum + place.services.length, 0);

/** "web and api in saas-app", or "5 services in 2 projects" past three. */
function servicesText(places: ServicesPlace[]): string {
  const all = total(places);
  if (all > NAMED) {
    const where = places.length === 1 ? places[0].name : count(places.length, "project", "projects");
    return `${count(all, "service", "services")} in ${where}`;
  }
  const parts = places.map((place) => `${joinWords(place.services)} in ${place.name}`);
  const several = parts.length > 1 && places.some((place) => place.services.length > 1);
  return several ? parts.join(", and ") : joinWords(parts);
}

export function stopServicesText(places: ServicesPlace[]): string {
  return `Stop ${servicesText(places)} too`;
}

/** What becomes of them, as the box is ticked now. */
export function keepServicesText(places: ServicesPlace[], stopping: boolean): string {
  const keep = total(places) === 1 ? "it keeps running with lpm closed" : "they keep running with lpm closed";
  return stopping ? `Otherwise ${keep}` : `${keep[0].toUpperCase()}${keep.slice(1)}`;
}
