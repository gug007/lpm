import { MACHINE } from "../../machineWords";
import { lostConnection } from "../../peer/lostConnection";

/** Why a file's diff didn't load. `hostName` is what this computer calls the
 *  connected one the project is on. */
export function loadFailureReason(message: string, hostName: string): string {
  switch (lostConnection(message)) {
    case "away":
      return `Can't reach ${hostName}`;
    case "timedOut":
      return `${hostName} took too long to answer`;
    case "unpaired":
      return `${MACHINE.OtherMachine} is no longer paired`;
    default:
      return message;
  }
}
