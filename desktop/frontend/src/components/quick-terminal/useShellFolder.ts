import { useCallback, useEffect, useState } from "react";
import { TerminalFolder } from "../../../bridge/commands";
import { useTerminalCommands } from "../../store/terminalCommands";

// The folder the shell is in now. One that says so at its prompt is followed as it
// goes; for another, the system is asked each time the window drops down.
export function useShellFolder(terminalId: string | null, startedIn: string, shown: boolean) {
  const told = useTerminalCommands((s) => (terminalId ? s.folders[terminalId] : undefined));
  const [known, setKnown] = useState<{ id: string; folder: string } | null>(null);

  useEffect(() => {
    if (!terminalId || !shown || told) return;
    let gone = false;
    TerminalFolder(terminalId)
      .then((folder: string | null) => {
        if (!gone && folder) setKnown({ id: terminalId, folder });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [terminalId, shown, told]);

  /** Sent there, by a shell that may not say it arrived. */
  const wentTo = useCallback(
    (folder: string) => {
      if (terminalId) setKnown({ id: terminalId, folder });
    },
    [terminalId],
  );

  return { folder: told ?? (known && known.id === terminalId ? known.folder : startedIn), wentTo };
}
