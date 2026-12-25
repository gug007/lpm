import { ReplacedEditsList } from "./components/ReplacedEditsList";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import type { FollowReplaced } from "./followApi";
import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";
import { putBackEdits, useReplacedEdits } from "./store/replacedEdits";

const toastId = (project: string) => `replaced-edits:${project}`;
const shownName = (project: string) => displayNameForProjectName(project, useAppStore.getState().projects);

/** A mirror took the other machine's version over something that was here. One
 *  message per copy, which stays until it's closed: it is the way back. */
export function announceReplaced({ project, replaced }: FollowReplaced, macName: string) {
  useReplacedEdits.getState().add(project, macName, replaced);
  show(project);
}

/** They are back, from this window or another. */
export function noteEditsBack(project: string, id: string) {
  if (!useReplacedEdits.getState().copies[project]) return;
  useReplacedEdits.getState().drop(project, id);
  show(project);
}

function show(project: string) {
  const copy = useReplacedEdits.getState().copies[project];
  if (!copy) {
    toast.dismiss(toastId(project));
    return;
  }
  const { macName, entries, restored } = copy;
  toast.info(`Replaced local changes in ${shownName(project)}`, {
    id: toastId(project),
    description: restored
      ? `Also saved before ${macName}'s version took their place.`
      : `${macName}'s version is here now. Yours was saved first${entries.length > 1 ? " each time" : ""}.`,
    content: <ReplacedEditsList project={project} onPutBack={(id, swap) => void putBack(project, id, swap)} />,
    duration: Infinity,
    onClose: () => useReplacedEdits.getState().forget(project),
  });
}

async function putBack(project: string, id: string, swap: boolean) {
  const macName = useReplacedEdits.getState().copies[project]?.macName ?? "";
  const done = await putBackEdits(project, id, swap);
  show(project);
  if (!done) return;
  const { swapped, offBranch, paused } = done;
  const text = [
    paused && `Syncing from ${macName} is paused, so they stay.`,
    offBranch && `${offBranch} has newer commits here, so they're on no branch.`,
    swapped && "What was here is saved too.",
  ];
  toast.success(`Your changes are back in ${shownName(project)}`, {
    description: text.filter(Boolean).join(" "),
    ...(swapped && {
      duration: Infinity,
      action: {
        label: "Put that back instead",
        onClick: () => {
          useReplacedEdits.getState().add(project, macName, swapped);
          show(project);
          void putBack(project, swapped.id, false);
        },
      },
    }),
  });
}
