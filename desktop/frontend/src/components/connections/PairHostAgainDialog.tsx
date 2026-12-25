import { sshAccount, type SshTarget } from "../../peer/sshTarget";
import { useServerSetup } from "../../peer/useServerSetup";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { ServerDialog } from "./ServerDialog";
import { ServerSetupQuestion } from "./ServerSetupQuestion";
import { ServerSetupSteps } from "./ServerSetupSteps";
import { SetupFailureNotice } from "./SetupFailureNotice";

// A server that no longer accepts this computer. There is nobody there to make an
// invite, so lpm gets one itself over SSH, the way it did when it was added.
export function PairHostAgainDialog({
  name,
  target,
  onClose,
  onPaired,
}: {
  name: string;
  target: SshTarget;
  onClose: () => void;
  onPaired: () => void;
}) {
  const setup = useServerSetup();
  const done = (slug: string | null) => {
    if (slug) onPaired();
  };

  return (
    <ServerDialog title={`Pair ${name} again`} onClose={onClose}>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
        lpm signs in to {target.host} over SSH and pairs with it again, installing lpm there if it's gone. Its name and
        projects stay.
      </p>
      {setup.steps && (
        <div className="mt-3">
          <ServerSetupSteps steps={setup.steps} host={target.host} waiting={!!setup.need} />
        </div>
      )}
      {setup.need && (
        <div className="mt-3">
          <ServerSetupQuestion
            need={setup.need}
            host={target.host}
            account={sshAccount(target)}
            onAnswer={(answers) => void setup.answer(answers).then(done)}
            onCancel={setup.cancel}
          />
        </div>
      )}
      {setup.failure && (
        <div className="mt-3">
          <SetupFailureNotice failure={setup.failure} />
        </div>
      )}
      {!setup.need && (
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_QUIET}>
            {setup.busy ? "Close" : "Cancel"}
          </button>
          <button
            type="button"
            autoFocus
            disabled={setup.busy}
            onClick={() => void setup.start(target, true).then(done)}
            className={BTN_PRIMARY}
          >
            {setup.busy ? "Pairing…" : setup.failure ? "Try again" : "Pair again"}
          </button>
        </div>
      )}
    </ServerDialog>
  );
}
