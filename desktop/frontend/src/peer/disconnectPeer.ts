import { PeerHostRevokeDevice, PeerRemove } from "../../bridge/commands";

// Lets a paired machine go: this computer stops opening it, and with `openerId`,
// its device here, it stops opening this computer too.
export async function disconnectPeer(slug: string, openerId?: string): Promise<void> {
  await Promise.allSettled([PeerRemove(slug), ...(openerId ? [PeerHostRevokeDevice(openerId)] : [])]);
}
