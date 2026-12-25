import type { SshTarget } from "../../peer/sshTarget";
import { ChangeAddressDialog } from "./ChangeAddressDialog";
import { CheckIdentityDialog } from "./CheckIdentityDialog";
import { PairHostAgainDialog } from "./PairHostAgainDialog";

export type PeerConnectionStep = "address" | "identity" | "pairAgain";

// What a server reached over SSH may need before it connects again: where it
// moved to, its identity checked, or a new pairing.
export function PeerConnectionDialog({
  step,
  slug,
  name,
  target,
  paused,
  onClose,
  onDone,
}: {
  step: PeerConnectionStep;
  slug: string;
  name: string;
  target: SshTarget;
  paused: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  if (step === "address")
    return (
      <ChangeAddressDialog
        slug={slug}
        name={name}
        current={target}
        paused={paused}
        onClose={onClose}
        onSaved={onDone}
      />
    );
  if (step === "identity")
    return <CheckIdentityDialog slug={slug} name={name} target={target} onClose={onClose} onSaved={onDone} />;
  return <PairHostAgainDialog name={name} target={target} onClose={onClose} onPaired={onDone} />;
}
