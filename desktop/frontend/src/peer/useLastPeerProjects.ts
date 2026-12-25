import { useEffect } from "react";
import type { ProjectInfo } from "../types";
import { noteListed, useAwayProjects, type AwayProjects } from "./awayProjects";
import { peerSlugOf } from "./markers";

/** What each paired computer listed last, for the ones that are away. `projects`
 *  is the app's own list, whose rows take over once a computer is in it. */
export function useLastPeerProjects(projects: ProjectInfo[]): AwayProjects {
  const lastKnown = useAwayProjects();
  useEffect(() => {
    noteListed(new Set(projects.flatMap((p) => peerSlugOf(p.name) ?? [])));
  }, [projects]);
  return lastKnown;
}
