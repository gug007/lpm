import { useCallback, useState, type ReactNode } from "react";
import type { SetupNeed } from "../../peer/serverSetup";
import { Modal } from "../ui/Modal";
import { ServerSetupQuestion } from "./ServerSetupQuestion";

interface Ask {
  retry: boolean;
  action: string;
  again: (password: string) => void;
}

// A host update or removal that sudo stopped for want of a password: ask for
// it, then run the same job again with it. Nothing is kept once it's sent.
export function useHostSudo(host: string): {
  askIfNeeded: (result: unknown, action: string, again: (password: string) => void) => boolean;
  dialog: ReactNode;
} {
  const [ask, setAsk] = useState<Ask | null>(null);

  const askIfNeeded = useCallback(
    (result: unknown, action: string, again: (password: string) => void) => {
      const need = (result as { needs?: SetupNeed } | null)?.needs;
      if (need?.kind !== "sudoPassword") return false;
      setAsk({ retry: need.retry, action, again });
      return true;
    },
    [],
  );

  const dialog = (
    <Modal
      open={!!ask}
      onClose={() => setAsk(null)}
      zIndexClassName="z-[60]"
      contentClassName="w-[380px] rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] p-3 shadow-2xl"
    >
      {ask && (
        <ServerSetupQuestion
          need={{ kind: "sudoPassword", retry: ask.retry }}
          host={host}
          account={host}
          action={ask.action}
          onAnswer={({ sudoPassword }) => {
            setAsk(null);
            if (sudoPassword) ask.again(sudoPassword);
          }}
          onCancel={() => setAsk(null)}
        />
      )}
    </Modal>
  );

  return { askIfNeeded, dialog };
}
