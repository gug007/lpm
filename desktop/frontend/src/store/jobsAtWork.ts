import { create } from "zustand";
import { jobsAtWork, type JobAtWork, type JobsByPlace } from "../jobsAtWork";
import type { JobInfo } from "../jobsFormat";
import { useAppStore } from "./app";

const useJobsAtWorkStore = create<{ places: JobsByPlace }>(() => ({ places: {} }));

const NONE: JobAtWork[] = [];

/** The automations at work in `project` right now. */
export const useJobsAtWork = (project: string): JobAtWork[] =>
  useJobsAtWorkStore((s) => s.places[project] ?? NONE);

/** Takes in the list as last read. A project whose lines say the same as before
 *  keeps the ones it has, so only the others are drawn again. */
export function publishJobsAtWork(jobs: JobInfo[]): void {
  const names = new Set(useAppStore.getState().projects.map((p) => p.name));
  const next = jobsAtWork(jobs, (project) => names.has(project));
  useJobsAtWorkStore.setState(({ places }) => {
    let changed = Object.keys(places).some((project) => !(project in next));
    for (const [project, list] of Object.entries(next)) {
      if (JSON.stringify(places[project]) === JSON.stringify(list)) next[project] = places[project];
      else changed = true;
    }
    return changed ? { places: next } : {};
  });
}
