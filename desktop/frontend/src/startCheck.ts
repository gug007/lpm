import { CheckStart } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { rememberStartAnyway, startedWithout } from "./startAnyway";
import { useStartCheck } from "./store/startCheck";
import type { StartItem } from "./types";

// A project on this computer answers at once. One on a paired computer answers
// over its link, and a slow one doesn't keep the start waiting.
const ANSWER_WITHIN_MS = 1000;

/** What a start of `profile` would miss, without what the project was already
 *  started without. Null when there's no telling. */
export async function missingBeforeStart(project: string, profile: string): Promise<StartItem[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ANSWER_WITHIN_MS);
  });
  try {
    const items = await Promise.race([CheckStart(project, profile), late]);
    if (!items) return null;
    const known = startedWithout(project);
    return items.filter((item) => !known.includes(item.id));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function startCheckTitle(count: number, label: string): string {
  if (count === 0) return `${label} is ready to start`;
  return `${count} ${count === 1 ? "thing" : "things"} to sort out before ${label} can start`;
}

interface StartHold {
  project: string;
  label: string;
  profile: string;
  items: StartItem[];
  detached: Set<string>;
  // Puts the project on screen.
  show: () => void;
  start: () => void;
}

/** Says what a start is waiting on, above the project. A project open in a
 *  window of its own isn't shown in this one, so a notice says it here. */
export function holdStart({ project, label, profile, items, detached, show, start }: StartHold): void {
  const { windowProject, hold } = useStartCheck.getState();
  if (windowProject ? project === windowProject : !detached.has(project)) {
    hold(project, { profile, items });
    if (!windowProject) show();
    return;
  }
  toast.warning(startCheckTitle(items.length, label), {
    id: `start-check:${project}`,
    description: items.map((item) => item.title).join(". "),
    action: {
      label: "Start anyway",
      onClick: () => {
        rememberStartAnyway(project, items.map((item) => item.id));
        start();
      },
    },
  });
}
