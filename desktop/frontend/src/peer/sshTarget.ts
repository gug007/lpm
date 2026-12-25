export interface SshTarget {
  host: string;
  user: string;
  port: number;
  key: string;
}

export const SSH_TARGET_HINT =
  "Use user@server, -p for a port, -i for a key, or a name from ~/.ssh/config.";

// What people have for a server is the ssh command in their shell history, so
// take it as it stands: `user@host`, `user@host:port`, or the whole command with
// its port, login and key.
//
// Deliberately NOT accepting `ssh://…`, a trailing path or any other option: this
// names a machine to connect to, and quietly ignoring the extra parts would hide a
// typo, or connect without the jump host someone asked for.
export function parseSshTarget(input: string): SshTarget | null {
  const words = input.trim().split(/\s+/);
  if (words.length > 1 && words[0] === "ssh") words.shift();

  const options: Record<string, string> = {};
  let destination = "";
  for (let i = 0; i < words.length; i++) {
    const option = /^-([pli])(.*)$/.exec(words[i]);
    if (option) {
      const value = option[2] || words[++i];
      if (!value) return null;
      options[option[1]] = value;
    } else if (destination || words[i].startsWith("-")) {
      return null;
    } else {
      destination = words[i];
    }
  }

  const target = parseDestination(destination);
  if (!target) return null;
  if (options.p !== undefined) {
    const port = parsePort(options.p);
    if (!port) return null;
    target.port = port;
  }
  return { ...target, user: target.user || (options.l ?? ""), key: options.i ?? "" };
}

function parseDestination(destination: string): Omit<SshTarget, "key"> | null {
  if (destination.includes("/")) return null;

  const at = destination.lastIndexOf("@");
  const user = at === -1 ? "" : destination.slice(0, at);
  const host = at === -1 ? destination : destination.slice(at + 1);
  if (at !== -1 && !user) return null;

  // One colon splits off a port. An IPv6 address has several and ends in digits
  // that aren't one, so its port needs brackets around the address, which ssh
  // itself doesn't take.
  const [, address = host, portText] =
    /^\[([^[\]]+)\](?::(\d+))?$/.exec(host) ?? /^([^:]+):(\d+)$/.exec(host) ?? [];
  const port = portText ? parsePort(portText) : 0;
  if (!address || port === null) return null;

  return { host: address, user, port };
}

function parsePort(text: string): number | null {
  const port = Number(text);
  return /^\d+$/.test(text) && port >= 1 && port <= 65535 ? port : null;
}

/** The text `parseSshTarget` reads as this target. */
export function formatSshTarget(target: SshTarget): string {
  return [
    sshAccount(target),
    ...(target.port ? ["-p", target.port] : []),
    ...(target.key ? ["-i", target.key] : []),
  ].join(" ");
}

/** Who the server knows this login as, for "Password for …". */
export function sshAccount({ user, host }: SshTarget): string {
  return user ? `${user}@${host}` : host;
}
