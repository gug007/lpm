import { errorText } from "../errorText";
import { toast } from "../notifications/toast";

// One after another, so the last tick or note is the one that stays.
let saving = Promise.resolve();

export function saveTick(work: () => Promise<void>) {
  saving = saving
    .then(work)
    .catch((err: unknown) => void toast.error(`Couldn't remember what you ticked: ${errorText(err)}`, { id: "disk-picks" }));
}

export function saveNote(work: () => Promise<void>) {
  saving = saving.then(work).catch(() => {});
}

export const allSaved = () => saving;
