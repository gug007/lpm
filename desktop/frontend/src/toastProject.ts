import type { ToastProject } from "./notifications/types";
import { useAppStore } from "./store/app";

/** A project as news about it names it, with the one it was duplicated from,
 *  so its notification setting can quiet it. */
export function toastProject(name: string): ToastProject {
  return { name, original: useAppStore.getState().projects.find((p) => p.name === name)?.parentName ?? null };
}
