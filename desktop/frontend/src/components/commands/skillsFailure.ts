import { peerLacks } from "../../peer/lacks";
import { loadFailureReason } from "../review/loadFailure";

const NOT_ALLOWED = /permission denied|access is denied|operation not permitted/i;

/** Why the skills couldn't be read, as one plain sentence. `host` is what this
 *  computer calls the connected one the project is on, null for a project here. */
export function skillsFailure(message: string, host: string | null): string {
  if (host) {
    const known = loadFailureReason(message, host);
    if (known !== message) return `${known}.`;
    if (peerLacks("list_lpm_commands", message)) return `${host} needs a newer lpm to show its skills.`;
  }
  if (NOT_ALLOWED.test(message)) return "lpm isn't allowed to open the folder they're in.";
  return host ? `Something went wrong on ${host}.` : "Something went wrong while opening their files.";
}
