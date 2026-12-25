import type { SetupNeed } from "./serverSetup";
import type { SshTarget } from "./sshTarget";
import type { SshIdentity } from "./usePeerState";

// What trying a server's address came to (peerclient/address.rs): where to
// connect from now on, what to ask first, or that SSH refused whoever answered.
// `silent` says SSH got in at `target` but no lpm answered there.
export interface AddressCheck {
  target?: SshTarget;
  silent?: boolean;
  needs?: SetupNeed;
  identity?: SshIdentity;
}
