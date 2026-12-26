import { errorText } from "./errorText";
import { toast } from "./notifications/toast";

/** Says so when something chosen on the Disk space page wasn't saved. */
export const saving = (work: Promise<void>) =>
  work.catch((err: unknown) => void toast.error(`Couldn't save that: ${errorText(err)}`));
