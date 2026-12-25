import { useCallback, useEffect, useState } from "react";
import type { MailAccount, MailCommands } from "./mailCommands";

const REFRESH_MS = 4000;

// A machine's mail accounts, read again every few seconds while shown so each
// one's listening state stays current. Null until read, with `failed` while it
// can't be: that isn't having no account.
export function useMailAccounts(mail: MailCommands) {
  const [accounts, setAccounts] = useState<MailAccount[] | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(
    () =>
      mail.list().then(
        (list) => {
          setAccounts(list);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [mail],
  );

  useEffect(() => {
    setAccounts(null);
    setFailed(false);
    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return { accounts, failed, refresh };
}
