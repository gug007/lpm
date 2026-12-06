import { useMemo, useState } from "react";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { useMachineClaudeStore } from "../store/machineClaude";

export interface UsageMachineOption {
  slug: string;
  name: string;
  server: boolean;
}

export interface UsageMachineChoice {
  /** The connected machine shown, by slug; null for this one. */
  host: string | null;
  /** Its name; null for this one. */
  name: string | null;
  /** The connected machines that could be shown instead. */
  others: UsageMachineOption[];
  pick: (slug: string | null) => void;
}

// The computer whose plan usage the Usage window shows. Accounts and their
// limits are per computer, and the sidebar meter reads the selected project's,
// so the window starts on that one too: otherwise the meter and the window it
// opens show two different logins' numbers.
export function useUsageMachine(): UsageMachineChoice {
  const selected = useAppStore((s) => s.selected);
  const aliases = useMachineClaudeStore((s) => s.aliases);
  const servers = useMachineClaudeStore((s) => s.servers);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);

  const wanted = picked === undefined ? peerSlugOf(selected) : picked;
  const host = wanted && wanted in aliases ? wanted : null;
  const others = useMemo(
    () =>
      Object.entries(aliases).map(([slug, name]) => ({ slug, name: name || slug, server: !!servers[slug] })),
    [aliases, servers],
  );

  return { host, name: host ? aliases[host] || host : null, others, pick: setPicked };
}
