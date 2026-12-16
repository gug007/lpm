import { useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { claudeLoginLink } from "../claudeLoginLink";

const KEPT = 20_000;

/** The link a sign-in terminal offers, once it has printed it. */
export function useClaudeLoginLink(terminalId: string | null): string | null {
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    setLink(null);
    if (!terminalId) return;
    let output = "";
    return EventsOn(`pty-output-${terminalId}`, (data: string) => {
      output = (output + data).slice(-KEPT);
      const found = claudeLoginLink(output);
      if (found) setLink(found);
    });
  }, [terminalId]);

  return link;
}
