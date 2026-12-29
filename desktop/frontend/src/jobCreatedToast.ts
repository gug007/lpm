import { runJobNow } from "./hooks/useJobCommands";
import type { HostZone } from "./hostZone";
import { describeFirstRun, slotDay } from "./jobsFirstRun";
import type { JobDraft } from "./jobsFormat";
import { draftToSchedule } from "./jobsScheduleDraft";
import { MIRROR_PROJECT } from "./mirror";
import { toast } from "./notifications/toast";
import type { ToastAction } from "./notifications/types";
import { stripMarker } from "./peer/markers";
import { showAutomation } from "./showAutomation";

interface CreatedJob {
  id: string;
  draft: JobDraft;
  // The folders it runs in, as the commands that act on it name them.
  folders: string[];
  // The project whose Automations tab it was made in.
  tab?: string;
  // The clock of the computer that runs it.
  zone?: HostZone;
}

const ON_SCREEN_MS = 12_000;

/** An automation just made, with the ways to try it: run it now, or open it. */
export function announceJobCreated({ id, draft, folders, tab, zone }: CreatedJob): void {
  const first = describeFirstRun(draftToSchedule(draft), "First run", new Date(), undefined, zone, slotDay)?.first;
  const shared = draft.everyProject || folders.length > 1;
  const project = !shared && stripMarker(folders[0]) ? folders[0] : null;
  // Where it opens: the tab it was made in while it runs there, else the page
  // of every automation, which a project's own window doesn't have.
  const from = tab ?? MIRROR_PROJECT ?? null;
  const host = from !== null && folders.includes(from) ? from : null;
  const open =
    host === null && MIRROR_PROJECT
      ? undefined
      : (run?: boolean) => showAutomation({ id, project, host, run });
  // One in several projects asks which, as its row's Run now does.
  const run = shared ? open && (() => open(true)) : () => runJobNow(folders[0], id);
  const actions: ToastAction[] = [];
  if (run) actions.push({ label: "Run now", onClick: run });
  if (open) actions.push({ label: "Open", onClick: () => open() });

  toast.success(draft.label.trim(), {
    description: first ? `Created. ${first}.` : "Created",
    event: "automation",
    actions,
    duration: ON_SCREEN_MS,
  });
}
