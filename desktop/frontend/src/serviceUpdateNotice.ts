import { GetProject } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { liveServices } from "./serviceExit";
import { useAppStore } from "./store/app";
import type { ProjectInfo, ServiceInfo } from "./types";

const RESTART_OFFER_MS = 12_000;

const env = (s: ServiceInfo) => JSON.stringify(Object.entries(s.env ?? {}).sort(([a], [b]) => a.localeCompare(b)));

/** Whether a running process would differ: its command on the computer that
 *  runs it, folder, port or variables. */
export function processChanged(before: ServiceInfo, after: ServiceInfo): boolean {
  return (
    before.cmd !== after.cmd ||
    (before.cwd ?? "") !== (after.cwd ?? "") ||
    before.port !== after.port ||
    env(before) !== env(after)
  );
}

export const isServiceLive = (projectName: string, service: string): boolean => {
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  return !!project?.running && liveServices(project).some((s) => s.name === service);
};

/** Says a service was saved, and when it `wasLive` with other settings, that it
 *  still runs with those. */
export async function noticeServiceUpdated(projectName: string, before: ServiceInfo, name: string, wasLive: boolean): Promise<void> {
  const after = wasLive ? await savedService(projectName, name) : undefined;
  if (!after || !processChanged(before, after)) {
    toast.success("Service updated");
    return;
  }
  // Its process is still known by the old name, which only a new start ends.
  if (name !== before.name) {
    toast.success("Service updated", {
      description: `${before.name} still runs with its old settings. Stop and start the project to run ${name}.`,
      duration: RESTART_OFFER_MS,
    });
    return;
  }
  toast.success("Service updated", {
    description: `${name} still runs with its old settings.`,
    action: { label: `Restart ${name}`, onClick: () => void useAppStore.getState().restartService(projectName, name) },
    duration: RESTART_OFFER_MS,
  });
}

async function savedService(projectName: string, name: string): Promise<ServiceInfo | undefined> {
  const project = (await GetProject(projectName).catch(() => null)) as ProjectInfo | null;
  return project?.allServices?.find((s) => s.name === name);
}
