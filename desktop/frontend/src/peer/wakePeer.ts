import { PeerWake } from "../../bridge/commands";
import { toast } from "../notifications/toast";

/** Wakes a paired computer that went to sleep. Its row says how that goes. */
export function wakePeer(slug: string, alias: string): void {
  PeerWake(slug).catch((err: unknown) => toast.error(`Couldn't wake ${alias}`, { description: String(err) }));
}
