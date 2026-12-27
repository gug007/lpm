import { cliLoginCommand, forgeWords, type ForgeKind } from "../gitForge";

export interface CloneSignIn {
  kind: ForgeKind;
  // GitHub, GitLab, or a server of one's own by its address.
  site: string;
  // The same repository over SSH.
  ssh: string;
  // What signs the site's own command line tool in, and git with it.
  login: string;
}

// How clonerun.rs words a remote that wanted a sign-in or turned one down.
const REFUSED = /asked for a sign-in|authentication failed/i;
const HTTPS_REPO = /^https?:\/\/(?:[^@/\s]+@)?([^/:?#\s]+)(?::\d+)?\/([^?#\s]+)/i;

// The two ways on when a private https repository on GitHub or GitLab turned
// git away; null for any other address or failure.
export function cloneSignIn(url: string, error: string): CloneSignIn | null {
  if (!REFUSED.test(error)) return null;
  const m = HTTPS_REPO.exec(url.trim());
  if (!m) return null;
  const host = m[1].toLowerCase();
  const kind: ForgeKind | null = host.includes("github") ? "github" : host.includes("gitlab") ? "gitlab" : null;
  if (!kind) return null;
  const path = m[2].replace(/\/+$/, "").replace(/\.git$/i, "");
  const main = `${kind}.com`;
  const login = cliLoginCommand({ kind, host, cliFound: true });
  return {
    kind,
    site: host === main ? forgeWords(kind).site : host,
    ssh: `git@${host}:${path}.git`,
    login: kind === "github" && host !== main ? `${login} --hostname ${host}` : login,
  };
}
