// What follows once the automation editor has written an automation: its switch,
// and the word that it's done.
import { SetJobEnabled } from "../bridge/commands";
import { announceJobCreated } from "./jobCreatedToast";
import type { JobDraft, JobInfo } from "./jobsFormat";
import { draftFolders } from "./jobsSave";
import { toast } from "./notifications/toast";
import type { HostZone } from "./hostZone";

interface SavedJob {
  id: string;
  draft: JobDraft;
  // As it was before; absent for a new one.
  before?: JobInfo;
  turnOn: boolean;
  // The projects of the machine holding it, and its slug when it's paired.
  everywhere: string[];
  host?: string;
  // The project whose Automations tab it was made in.
  tab?: string;
  zone?: HostZone;
}

export const isOff = (job: JobInfo) => job.valid && !job.enabled;

export async function afterJobSaved({ id, draft, before, turnOn, everywhere, host, tab, zone }: SavedJob) {
  const folders = draftFolders(draft, everywhere, host);
  if (!before) {
    announceJobCreated({ id, draft, folders, tab, zone });
    return;
  }
  // The switch is kept per folder and id: one that is off stays off in the
  // projects it moved to, unless it's being turned on.
  if (isOff(before)) await Promise.all(folders.map((folder) => SetJobEnabled(folder, id, turnOn)));
  toast.success("Automation updated");
}
