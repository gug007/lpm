import type { ClaudeAccount } from "../../types";

interface MachineLogins {
  accounts: ClaudeAccount[];
  statuses: Record<string, { email: string }>;
}

export const INHERIT_OPTION = "__inherit__";

// The accounts of a project's machine as an account select offers them.
export function accountOptions(machine: MachineLogins | null): { value: string; label: string }[] {
  return (machine?.accounts ?? []).map(({ id, label }) => {
    const email = machine?.statuses[id]?.email;
    return { value: id, label: email ? `${label} — ${email}` : label };
  });
}
