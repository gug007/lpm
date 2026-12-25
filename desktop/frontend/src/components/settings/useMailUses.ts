import { useCallback, useEffect, useRef, useState } from "react";
import { EventsOn } from "../../../bridge/runtime";
import type { MailAccount, MailCommands } from "./mailCommands";
import type { MailUses } from "./mailUses";

// Which automations use each of a machine's mail accounts: read once they're
// listed, and again when one of them or an automation changes. Null while that
// isn't known, which is never the same as "none".
export function useMailUses(mail: MailCommands, accounts: MailAccount[] | null) {
  const [uses, setUses] = useState<MailUses | null>(null);
  const asked = useRef(0);
  const refresh = useCallback(() => {
    const mine = ++asked.current;
    const settle = (next: MailUses | null) => {
      if (mine === asked.current) setUses(next);
    };
    void mail.uses().then(settle, () => settle(null));
  }, [mail]);
  const listed = accounts?.map((a) => `${a.id} ${a.name} ${a.state}`).join("\n") ?? "";

  useEffect(() => setUses(null), [mail]);
  useEffect(() => {
    if (!listed) return;
    refresh();
    return EventsOn("job-status", refresh);
  }, [listed, refresh]);

  return { uses, refresh };
}
