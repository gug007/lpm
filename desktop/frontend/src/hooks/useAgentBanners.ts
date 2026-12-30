import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { openAgentNews } from "../openAgentNews";
import { useAppStore } from "../store/app";
import { GLOBAL_TERMINALS_KEY } from "../terminals";

interface OpenedBanner {
  project: string;
  /** Empty when the tab can't be told any more. */
  pane: string;
}

/** A system banner about an agent was clicked: its tab opens in the window its
 *  project is in, `own` naming the project of a detached one. */
export function useAgentBanners(own?: string): void {
  useEffect(
    () =>
      EventsOn("agent-banner-opened", ({ project, pane }: OpenedBanner) => {
        const { projects, detached } = useAppStore.getState();
        if (own ? project !== own : detached.has(project)) return;
        if (project !== GLOBAL_TERMINALS_KEY && !projects.some((p) => p.name === project)) return;
        openAgentNews(project, pane);
      }),
    [own],
  );
}
