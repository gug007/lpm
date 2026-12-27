import { listPhrase } from "./cronDescribe";
import type { Chord } from "./keys";
import { isMac } from "./platform";
import { EVERY_SERVICE, projectStartProfile } from "./projectStartProfile";
import { liveServices, projectUp, restartingServicesOf } from "./serviceExit";
import type { ProjectInfo } from "./types";

export type HeaderRunKind = "start" | "stop" | "restart";

/** What the header's Start button does to the open project, and to what. */
export interface HeaderRun {
  kind: HeaderRunKind;
  /** The declared profile a start runs, or "" when it isn't one by name. */
  profile: string;
  services: string[];
}

type RunProject = Pick<ProjectInfo, "running" | "services" | "allServices" | "profiles" | "activeProfile" | "lastProfile">;

export const START_STOP_CHORD: Chord = { key: ".", meta: true, shift: !isMac };

// Once everything it started has ended there is nothing left to stop, so the
// button runs it all again.
export function headerRun(project: RunProject): HeaderRun {
  if (project.running) {
    if (!projectUp(project)) return { kind: "restart", profile: "", services: project.services.map((s) => s.name) };
    const up = [...liveServices(project), ...restartingServicesOf(project)];
    return { kind: "stop", profile: "", services: up.map((s) => s.name) };
  }
  const name = projectStartProfile(project) || EVERY_SERVICE;
  const declared = project.profiles.find((p) => p.name === name);
  return {
    kind: "start",
    profile: declared?.name ?? "",
    services: declared?.services ?? project.allServices.map((s) => s.name),
  };
}

export const HEADER_RUN_VERB: Record<HeaderRunKind, string> = { start: "Start", stop: "Stop", restart: "Restart" };
const NAMED = 6;

/** "Start web and api", "Start frontend: web", "Stop web and api". */
export function headerRunText({ kind, profile, services }: HeaderRun): string {
  if (services.length === 0) return [HEADER_RUN_VERB[kind], profile].filter(Boolean).join(" ");
  const named = services.length > NAMED ? [...services.slice(0, NAMED - 1), `${services.length - NAMED + 1} more`] : services;
  const list = listPhrase(named);
  return profile && profile !== EVERY_SERVICE ? `${HEADER_RUN_VERB[kind]} ${profile}: ${list}` : `${HEADER_RUN_VERB[kind]} ${list}`;
}
