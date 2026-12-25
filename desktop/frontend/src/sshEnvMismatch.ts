import { MACHINE } from "./machineWords";

// Why the agents on an SSH server can't show their status here. Its terminals
// can open in a different environment than lpm's own connection (gateway vs
// container, different user), so the status socket is bound where they can't
// reach it; it can have nothing to send a status with; or its SSH server won't
// carry one. The backend finds out and emits one of two events
// (sshstatuswarn.rs); this module turns them into the warning people read.

export type SshStatusProblem = "environment" | "tools" | "forwarding";

export interface SshStatusWarning {
  // Tells servers apart; `label` is the one to show.
  host: string;
  label: string;
  problem: SshStatusProblem;
}

interface Payload {
  host: string;
  hostLabel: string;
  reason: string;
}

function warning(payload: unknown, problem: (p: Partial<Payload>) => SshStatusProblem | null): SshStatusWarning | null {
  const p = payload as Partial<Payload> | null;
  if (!p || typeof p.hostLabel !== "string" || p.hostLabel === "") return null;
  const found = problem(p);
  return found && { host: sshHostOf(p) ?? p.hostLabel, label: p.hostLabel, problem: found };
}

export const parseSshEnvMismatch = (payload: unknown) => warning(payload, () => "environment");

export const parseSshUndeliverable = (payload: unknown) =>
  warning(payload, ({ reason }) => (reason === "tools" || reason === "forwarding" ? reason : null));

/** The server an event is about, as the warnings name it. */
export function sshHostOf(payload: unknown): string | null {
  const host = (payload as Partial<Payload> | null)?.host;
  return typeof host === "string" && host !== "" ? host : null;
}

const WHAT_TO_DO: Record<SshStatusProblem, string> = {
  tools: "Install python3 or perl on the server to see when they are working, waiting or done.",
  forwarding:
    "Its SSH server doesn't let lpm forward a socket. Allow StreamLocalForwarding for your user to see when they are working, waiting or done.",
  environment: `Terminals on that server open in a different environment than the connection lpm sets up, so nothing they report reaches ${MACHINE.thisMachine}. Point the project at the server's direct SSH address.`,
};

export function sshStatusWarningText({ label, problem }: SshStatusWarning): { title: string; description: string } {
  return { title: `Agents on ${label} can't show their status here`, description: WHAT_TO_DO[problem] };
}
