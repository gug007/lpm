import { parseSshTarget, SSH_TARGET_HINT, type SshTarget } from "../peer/sshTarget";

// What people have for a server is a line from their shell history, and the Host
// field of an SSH project takes one: `ssh -p 2222 deploy@web-1`, `deploy@web-1`
// or `web-1:2222` fill the fields it names.

const PLAIN_HOST = /^(?:[^\s@/[\]:]+|[^\s@/[\]]*:[^\s@/[\]]*:[^\s@/[\]]*)?$/;

function unkeptOption(line: string): string | null {
  return line.split(/\s+/).find((word) => /^-[^pli]/.test(word))?.slice(0, 2) ?? null;
}

/** Why a line in the Host field can't be taken; null for a host or a good line. */
export function hostLineProblem(text: string): string | null {
  const line = text.trim();
  if (PLAIN_HOST.test(line) || parseSshTarget(line)) return null;
  const option = unkeptOption(line);
  return option
    ? `lpm can't keep ${option} here. Put it in ~/.ssh/config under a name, then type that name.`
    : SSH_TARGET_HINT;
}

/** What a line in the Host field names, null when it is a host by itself. */
export function readHostLine(text: string): SshTarget | null {
  const line = text.trim();
  return PLAIN_HOST.test(line) ? null : parseSshTarget(line);
}
