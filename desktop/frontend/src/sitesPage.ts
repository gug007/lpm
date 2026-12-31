import { isPeerName, peerSlugOf } from "./peer/markers";
import { isLinuxHost } from "./peer/platform";
import type { PeerClient } from "./peer/usePeerState";

/** Whether a project has a Browser & sign-ins page here: not on an SSH host, whose
 *  agents have no agent browser, nor on a paired Mac, which keeps its own. A paired
 *  server keeps no logins, so its projects' are kept here (SERVER_LOGIN_COMMANDS). */
export function hasSitesPage(project: string, sshRemote: boolean, peers: readonly PeerClient[]): boolean {
  if (sshRemote) return false;
  if (!isPeerName(project)) return true;
  const slug = peerSlugOf(project);
  return peers.some((p) => p.slug === slug && isLinuxHost(p));
}
