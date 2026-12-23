import type { CommandMap } from "../backend";
import { NO_HISTORY } from "../../workHistory";
import { NO_WORK } from "../../workSharing";

// The demo has no other computer to share a project's heavy work with.
export const workSharingCommands: CommandMap = {
  work_sharing: () => NO_WORK,
  work_history: () => NO_HISTORY,
};
