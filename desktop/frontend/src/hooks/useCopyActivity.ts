import { copyActivity, type CopyActivity } from "../copyActivity";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { useNow } from "./useNow";

// What runs in a copy right now, kept up to date while there is something.
export function useCopyActivity(copy: ProjectInfo): CopyActivity | null {
  const live = useAppStore((s) => s.projects.find((p) => p.name === copy.name)) ?? copy;
  const activity = copyActivity(live, Date.now());
  useNow((activity?.agents.length ?? 0) > 0);
  return activity;
}
