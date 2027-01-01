// A project's Browser & sign-ins page: the sites its agents can sign in to,
// what lpm last saw of each, and what happened lately.
import { dayLabel } from "./conversation/rowLabels";
import { MACHINE } from "./machineWords";
import { isPeerName, peerSlugOf, prefixName } from "./peer/markers";
import { relativeAgo } from "./relativeTime";
import { startOfDay } from "./sendLater/time";
import type { SignInCode, SignInRule, SignInShare } from "./signin";

export const SITES_EVENT = "sites-changed";

export type SiteBelongs = "own" | "shared" | "none";

export interface SiteRow {
  site: string;
  username: string;
  /** Empty for a site signed in to with no login saved. */
  loginId: string;
  belongs: SiteBelongs;
  /** The project that saved a shared login. */
  owner: string;
  sharedWith: string[];
  /** This project saved it, so it can change it. */
  mine: boolean;
  rule: SignInRule | null;
  code: SignInCode | null;
  /** The 1Password item it's read from, by name; empty when lpm keeps its password. */
  item: string;
  url: string;
  /** "in", "out", or "" before lpm has looked. */
  status: "in" | "out" | "";
  checked: number;
  outSince: number;
  lastAgent: string;
  lastUsed: number;
  /** Agents may not ask to sign in here. */
  never: boolean;
}

export interface SiteActivity {
  ts: number;
  project: string;
  site: string;
  agent: string;
  result: string;
  how: string;
  login: string;
}

export type AgentBrowserMode = "lpm" | "my-chrome";

export interface AgentBrowserInfo {
  ok: boolean;
  error?: string;
  /** The project family whose browser it is. */
  project?: string;
  mode?: AgentBrowserMode;
  running?: boolean;
  keptOpen?: boolean;
  noScreen?: boolean;
  /** Agents connected right now. */
  connected?: number;
  /** The lpm extension, and the folder to load it from. */
  myChrome?: { connected: boolean; browser: string | null; extension?: string };
}

export interface SitesPageData {
  sites: SiteRow[];
  activity: SiteActivity[];
  browser: AgentBrowserInfo;
  /** Its duplicates and worktrees, which share its browser and logins. */
  family: string[];
  /** The other projects a login can be shared with. */
  projects: string[];
  touchId: boolean;
  /** 1Password's command line tool is on the computer that keeps the logins. */
  onePassword: boolean;
  /** The paired server whose project it is: it has no screen and keeps no
   * logins, so this Mac keeps them and sends one over when an agent asks. */
  machine: string;
}

/** The 1Password item a login is read from. */
export interface VaultItem {
  id: string;
  vaultId: string;
  title: string;
}

/** A website login 1Password keeps, with nothing secret in it. */
export interface VaultLogin extends VaultItem {
  username: string;
  vault: string;
  /** The hosts it's for. */
  sites: string[];
}

export interface VaultLoginHas {
  username: string;
  password: boolean;
  /** lpm can make its one-time password. */
  code: boolean;
}

/** The code a pasted setup key makes now, and the seconds until the next. */
export interface LoginCodeNow {
  code: string;
  left: number;
}

/** "492018" as people read it out: "492 018". */
export const spacedCode = (code: string): string => {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
};

/** The logins for `site` first, each group as 1Password lists it. */
export function vaultLoginsFor(logins: VaultLogin[], site: string): VaultLogin[] {
  const host = siteOfAddress(site);
  const near = (login: VaultLogin) =>
    host !== "" && login.sites.some((s) => s === host || s.endsWith(`.${host}`) || host.endsWith(`.${s}`));
  return [...logins.filter(near), ...logins.filter((login) => !near(login))];
}

/** A login typed in on the page. Password and key left empty keep an edited login's. */
export interface LoginInput {
  site: string;
  username: string;
  password: string;
  /** The 1Password item to read the password from instead. */
  item?: VaultItem;
  share: SignInShare;
  projects: string[];
  code: SignInCode;
  key: string;
  rule: SignInRule;
}

/** What's wrong with a typed login's fields, in words to show under each. */
export interface LoginProblems {
  site?: string;
  key?: string;
}

export type AgentBrowserAction =
  "open" | "stop" | "use" | "extension" | "clear";

/**
 * What "Sign in" on a row did: lpm signed in, a code or an approval is the
 * person's to finish, or the site is open for them, with why when lpm tried
 * and couldn't.
 */
export interface SiteSignIn {
  how: "done" | "finish" | "opened";
  note: string;
}

/** A login in the file Chrome exported, without its password. */
export interface ChromeImportRow {
  site: string;
  username: string;
  /** The project already keeps this login: an import only replaces its password. */
  saved: boolean;
  /** The project's agents have been to the site. */
  used: boolean;
  sensitive: boolean;
}

export interface ChromeImportFile {
  /** Names the picked file to lpm, which reads and deletes no other. */
  token: string;
  name: string;
  rows: ChromeImportRow[];
}

export type ImportRule = Exclude<SignInRule, "self">;

export const importKey = (row: Pick<ChromeImportRow, "site" | "username">) =>
  `${row.site}\n${row.username}`;

/** A login the project's agents likely need: one it keeps, or a site they've
 * been to. Import from Chrome ticks these for the person. */
export const suggestedImport = (row: ChromeImportRow) => row.saved || row.used;

export const RULE_LABELS: Record<SignInRule, string> = {
  always: "Always · no prompts",
  ask: "Ask each time",
  touchId: "Ask with Touch ID",
  self: "Only I sign in",
};

/** The site a typed address names, as lpm saves it: "console.acme.dev" from
 * "https://Console.acme.dev/login?next=/". */
export function siteOfAddress(address: string): string {
  const rest = address.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const host = rest.split(/[/?#]/)[0];
  return host.slice(host.lastIndexOf("@") + 1).toLowerCase();
}

/** Where a row's site opens: its front page, rather than the sign-in page lpm
 * last saw an agent ask at. */
export function siteAddress(row: Pick<SiteRow, "site" | "url">): string {
  const seen = URL.canParse(row.url) ? new URL(row.url) : null;
  return seen?.host === row.site ? `${seen.origin}/` : row.site;
}

/** The saved login a save under this site and username would replace, as lpm
 * decides it (logins/mod.rs): one this project saved, shared or not, and never
 * one another project shares with it. */
export function replacedLogin(
  rows: SiteRow[],
  site: string,
  username: string,
): SiteRow | undefined {
  const host = siteOfAddress(site);
  const name = username.trim();
  return rows.find(
    (row) =>
      row.loginId && row.mine && row.site === host && row.username === name,
  );
}

export function siteStatus(row: SiteRow): string {
  if (row.never) return "Never";
  if (row.status === "in") return "Signed in";
  if (row.status === "out")
    return row.outSince
      ? `Signed out ${relativeAgo(row.outSince)}`
      : "Signed out";
  return "Not checked yet";
}

/** When an agent may use the row's login. */
export function siteRule(row: SiteRow): string {
  if (row.never) return "Agents can’t ask";
  return row.rule ? RULE_LABELS[row.rule] : "You sign in";
}

export function lastUsed(row: SiteRow): string {
  if (!row.lastUsed) return "Not yet";
  const when = relativeAgo(row.lastUsed);
  return row.lastAgent ? `${row.lastAgent} · ${when}` : `You · ${when}`;
}

/** A project the page names, as this computer's project list knows it: a
 * paired Mac answers with its own names, which the page's project marks. */
export function siteProjectKey(name: string, pageProject: string): string {
  const slug = peerSlugOf(pageProject);
  return slug && name && !isPeerName(name) ? prefixName(slug, name) : name;
}

/** Who a row's login belongs to, as its column says it. */
export function belongsLabel(
  row: SiteRow,
  project: string,
  nameOf: (project: string) => string,
): string {
  if (row.belongs === "none") return "No login saved";
  if (row.belongs === "own") return nameOf(project);
  if (row.sharedWith.includes("*")) return `Shared · all projects`;
  return row.owner === project
    ? `Shared · ${row.sharedWith.length} more`
    : `Shared by ${nameOf(row.owner)}`;
}

const HOW: Record<string, string> = {
  always: "Always, no prompt",
  mac: `you approved on ${MACHINE.thisMachine}`,
  touchId: "you approved with Touch ID",
  phone: "you approved on your phone",
  otherMac: `you approved on ${MACHINE.anotherMachine}`,
  self: "you signed in for it",
  you: "from the Sites list",
};

/** One activity line, with no password or code in it: there are none to show.
 * `name` is the page's project as the sidebar names it. */
export function activityLine(act: SiteActivity, name: string): string {
  const who = act.agent || "An agent";
  if (act.result === "signed_out") {
    return act.how === "check"
      ? `lpm found ${act.site} signed out`
      : `You signed ${name}'s agents out of ${act.site}`;
  }
  if (act.result === "denied") {
    const where =
      act.how === "phone"
        ? " on your phone"
        : act.how === "mac"
          ? ` on ${MACHINE.thisMachine}`
          : "";
    return `${who} asked for ${act.site} · you denied it${where}`;
  }
  if (act.result === "timeout")
    return `${who} asked for ${act.site} · no one answered`;
  if (act.result === "imported")
    return `You imported the login for ${act.site} from Chrome`;
  const subject = act.agent || (act.how === "you" ? "You" : who);
  const login =
    act.login === "own"
      ? ` with ${name}'s login`
      : act.login === "shared"
        ? " with the shared login"
        : "";
  const how = subject === "You" ? "" : HOW[act.how];
  return `${subject} signed in to ${act.site}${login}${how ? ` · ${how}` : ""}`;
}

export interface ActivityDay {
  start: number;
  /** "Today", "Yesterday", or the date. */
  label: string;
  acts: SiteActivity[];
}

/** The activity, newest first, under the day each line happened on. */
export function activityDays(
  activity: SiteActivity[],
  now = Date.now(),
): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const act of activity) {
    const start = startOfDay(act.ts * 1000);
    const last = days[days.length - 1];
    if (last?.start === start) last.acts.push(act);
    else days.push({ start, label: dayLabel(start, now), acts: [act] });
  }
  return days;
}
