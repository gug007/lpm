import type { main } from "../bridge/models";

export const SSH_HOSTS_SHOWN = 4;

const GIT_SITE = /(^|\.)(github\.com|gitlab\.com|bitbucket\.org)$/i;

// A git site is in most SSH configs, but nothing can be set up on it.
const isServer = (h: main.SSHConfigHost) =>
  h.user !== "git" && !GIT_SITE.test(h.name) && !GIT_SITE.test(h.hostName ?? "");

export const sshServers = (hosts: main.SSHConfigHost[]): main.SSHConfigHost[] => hosts.filter(isServer);

// "ci@10.0.4.17, port 2222": where a saved name leads. Empty when the config
// says nothing more than the name.
export function sshHostAddress(h: main.SSHConfigHost): string {
  const host = h.hostName || (h.user ? h.name : "");
  const login = h.user ? `${h.user}@${host}` : host === h.name ? "" : host;
  const port = h.port && h.port !== 22 ? `port ${h.port}` : "";
  return [login, port].filter(Boolean).join(", ");
}

// The servers in this computer's SSH config that what is typed so far could
// mean. One typed in full has nothing left to offer.
export function matchingSshHosts(hosts: main.SSHConfigHost[], typed: string): main.SSHConfigHost[] {
  const text = typed.trim().toLowerCase();
  return sshServers(hosts)
    .filter((h) => h.name.toLowerCase() !== text)
    .filter((h) => `${h.name} ${sshHostAddress(h)}`.toLowerCase().includes(text))
    .slice(0, SSH_HOSTS_SHOWN);
}
