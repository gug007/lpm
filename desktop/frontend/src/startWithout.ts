import { StartWithout } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { peerLacks } from "./peer/lacks";
import { EVERY_SERVICE } from "./projectStartProfile";
import { useAppStore } from "./store/app";
import type { ProjectInfo } from "./types";

/** A start that can go on without the services whose port is taken. */
export interface StartRest {
  profile: string;
  // The services picked; none for the whole profile.
  services: string[];
}

/** What a start brings up when `leftOut` stay off, those they need first. What
 *  the left out ones would serve is already on their ports, so the services
 *  that need them start as well. */
export function startsWithout(
  project: Pick<ProjectInfo, "allServices" | "profiles" | "services">,
  { profile, services }: StartRest,
  leftOut: readonly string[],
): string[] {
  const defs = new Map(project.allServices.map((s) => [s.name, s]));
  const named = project.profiles.find((p) => p.name === (profile || EVERY_SERVICE));
  const picked = services.length > 0 ? services : (named?.services ?? [...defs.keys()]);
  const started = new Set(services.length > 0 ? project.services.map((s) => s.name) : []);
  const out = new Set<string>();
  const seen = new Set(leftOut);
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const dep of defs.get(name)?.dependsOn ?? []) visit(dep);
    if (defs.has(name) && (!started.has(name) || services.includes(name))) out.add(name);
  };
  picked.forEach(visit);
  return picked.some((name) => out.has(name)) ? [...out] : [];
}

/** What the started services need that isn't started itself: a start left it off. */
export function neededButOff(project: Pick<ProjectInfo, "services">): string[] {
  const started = new Set(project.services.map((s) => s.name));
  return [...new Set(project.services.flatMap((s) => s.dependsOn ?? []))].filter((name) => !started.has(name));
}

/** Starts it, leaving those services off. */
export async function startWithout(name: string, rest: StartRest, leftOut: string[]): Promise<void> {
  const { projects, refreshProjects } = useAppStore.getState();
  try {
    await StartWithout(name, rest.profile, rest.services, leftOut);
    await refreshProjects();
  } catch (err) {
    const why = peerLacks("start_without", err)
      ? "Update lpm on that computer to start the other services."
      : String(err);
    toast.error(`Failed to start ${displayNameForProjectName(name, projects)}: ${why}`);
  }
}
