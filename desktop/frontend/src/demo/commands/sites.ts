import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { wait } from "../wait";
import { originalName, projects, record } from "./state";
import type { SignInLogin, SignInRequest } from "../../signin";
import type { SignInOutcome } from "./signin";
import { setupKey } from "./loginSecrets";
import {
  SITES_EVENT,
  importKey,
  replacedLogin,
  type AgentBrowserInfo,
  type ChromeImportFile,
  type LoginInput,
  type LoginProblems,
  type SiteActivity,
  type SiteRow,
  type SitesPageData,
} from "../../sites";

// A sample project's Browser & sign-ins page: two logins of its own, one shared
// by every project, a site signed out an hour ago, and what agents did today.
interface Family {
  sites: SiteRow[];
  activity: SiteActivity[];
  browser: AgentBrowserInfo;
}

const families = new Map<string, Family>();

const CHROME_EXPORT: [string, string][] = [
  ["app.netlify.com", "dev@acme.dev"],
  ["console.acme.dev", "dev@acme.dev"],
  ["dashboard.stripe.com", "billing@acme.dev"],
  ["figma.com", "dev@acme.dev"],
  ["linear.app", "dev@acme.dev"],
  ["localhost:3000", "admin"],
  ["mail.google.com", "dev@acme.dev"],
  ["news.ycombinator.com", "acmedev"],
  ["vercel.com", "dev@acme.dev"],
];
let nextId = 1;

const now = () => Math.floor(Date.now() / 1000);

function row(project: string, site: string, more: Partial<SiteRow>): SiteRow {
  return {
    site,
    username: "",
    loginId: "",
    belongs: "own",
    owner: project,
    sharedWith: [],
    mine: true,
    rule: "ask",
    code: "none",
    item: "",
    url: `https://${site}/`,
    status: "in",
    checked: now() - 600,
    outSince: 0,
    lastAgent: "",
    lastUsed: 0,
    never: false,
    ...more,
  };
}

function family(project: string): Family {
  const name = originalName(project);
  let found = families.get(name);
  if (found) return found;
  const t = now();
  found = {
    sites: [
      row(name, "console.acme.dev", { username: "dev@acme.dev", loginId: "l1", rule: "always", code: "key", lastAgent: "Codex", lastUsed: t - 40 }),
      row(name, "github.com", {
        username: "acme-bot",
        loginId: "l2",
        belongs: "shared",
        owner: "design-system",
        sharedWith: ["*"],
        mine: false,
        rule: "touchId",
        lastAgent: "Claude",
        lastUsed: t - 3 * 3600,
      }),
      row(name, "linear.app", { username: "dev@acme.dev", loginId: "l3", status: "out", outSince: t - 2 * 3600, lastAgent: "Claude", lastUsed: t - 26 * 3600 }),
      row(name, "localhost:3000", { loginId: "", belongs: "none", owner: "", rule: null, code: null, url: "http://localhost:3000/admin", lastAgent: "Codex", lastUsed: t - 5 * 3600 }),
    ],
    activity: [
      { ts: t - 40, project: name, site: "console.acme.dev", agent: "Codex", result: "signed_in", how: "always", login: "own" },
      { ts: t - 2 * 3600, project: name, site: "linear.app", agent: "", result: "signed_out", how: "check", login: "" },
      { ts: t - 3 * 3600, project: name, site: "github.com", agent: "Claude", result: "signed_in", how: "phone", login: "shared" },
      { ts: t - 4 * 3600, project: name, site: "billing.stripe.com", agent: "Codex", result: "denied", how: "mac", login: "" },
    ],
    browser: { ok: true, mode: "lpm", running: true, keptOpen: false, noScreen: false, connected: 2, myChrome: { connected: false, browser: null, extension: "/Users/demo/.lpm/chrome-extension" } },
  };
  families.set(name, found);
  return found;
}

function changed(project: string) {
  emitEvent(SITES_EVENT, { project: originalName(project) });
}

function input(args: Record<string, unknown>): LoginInput {
  return args.login as LoginInput;
}

export function host(site: string): string {
  return site.trim().replace(/^https?:\/\//, "").split("/")[0].toLowerCase();
}

const SENSITIVE = /google|stripe|mail|bank/;

/** The saved logins an agent's `lpm signin` could use, as its card shows them. */
export function siteLogins(project: string, site: string): SignInLogin[] {
  return family(project)
    .sites.filter((s) => s.site === site && s.loginId && s.rule)
    .sort((a, b) => Number(b.mine) - Number(a.mine))
    .map((found) => ({
      id: found.loginId,
      username: found.username,
      rule: found.rule ?? "ask",
      code: found.code ?? "none",
      shared: !found.mine,
      owner: found.mine ? "" : found.owner,
      lastUsed: found.lastUsed,
      canFill: found.rule !== "self",
      wrongPassword: false,
      sensitive: SENSITIVE.test(site),
      keptOn: "",
      via: "",
    }));
}

export const siteNever = (project: string, site: string): boolean =>
  family(project).sites.some((s) => s.site === site && s.never);

/** "Never for" the site on an agent's request, or its lifting. */
export function setSiteNever(project: string, site: string, never: boolean) {
  const f = family(project);
  const found = f.sites.find((s) => s.site === site);
  if (found) found.never = never;
  else if (never) {
    f.sites.push(row(originalName(project), site, { belongs: "none", rule: null, code: null, status: "", checked: 0, never }));
  }
  changed(project);
}

function markIn(found: SiteRow, agent: string) {
  Object.assign(found, { status: "in", outSince: 0, checked: now(), lastAgent: agent, lastUsed: now() });
}

export function siteSignedIn(project: string, site: string): boolean {
  return family(project).sites.some((s) => s.site === site && s.status === "in");
}

/** How an agent's sign-in ended, on the Sites list and in Activity. */
export function recordSignIn(
  { project, site, agent, login }: SignInRequest,
  result: SignInOutcome,
  how: string,
  always: boolean,
) {
  const f = family(project);
  const found =
    f.sites.find((s) => s.site === site && s.loginId === login?.id) ??
    f.sites.find((s) => s.site === site);
  if (found && result === "signed_in") {
    markIn(found, agent);
    if (always && found.mine) found.rule = "always";
  }
  const used = result === "signed_in" && how !== "self" && found?.loginId ? found.belongs : "";
  f.activity.unshift({ ts: now(), project: originalName(project), site, agent, result, how, login: used });
  if (result === "signed_in") record("signin", project, site);
  changed(project);
}

export const sitesCommands: CommandMap = {
  sites_page: ({ project }): SitesPageData => {
    const name = String(project);
    const f = family(name);
    const all = [...projects.values()];
    record("sites", name, "open");
    return {
      sites: structuredClone(f.sites),
      activity: structuredClone(f.activity),
      browser: structuredClone(f.browser),
      family: all.filter((p) => p.parentName === originalName(name)).map((p) => p.name),
      projects: all.filter((p) => !p.parentName && p.name !== originalName(name)).map((p) => p.name),
      touchId: true,
      onePassword: true,
      machine: "",
    };
  },
  sites_check: async ({ project }) => {
    await wait(900);
    for (const site of family(String(project)).sites) site.checked = now();
    changed(String(project));
  },
  site_sign_in: async ({ project, site }) => {
    const f = family(String(project));
    const found = f.sites.find((s) => s.site === site);
    if (!found || !found.loginId || found.rule === "self") return { how: "opened", note: "" };
    await wait(1200);
    markIn(found, "");
    f.activity.unshift({ ts: now(), project: originalName(String(project)), site: found.site, agent: "", result: "signed_in", how: "you", login: found.belongs });
    changed(String(project));
    return { how: "done", note: "" };
  },
  site_signed_in: ({ project, site, done }) => {
    const found = family(String(project)).sites.find((s) => s.site === site);
    if (found && done) Object.assign(found, { status: "in", outSince: 0, checked: now() });
    changed(String(project));
  },
  site_sign_out: ({ project, site }) => {
    const f = family(String(project));
    const found = f.sites.find((s) => s.site === site);
    if (found) Object.assign(found, { status: "out", outSince: now(), checked: now() });
    f.activity.unshift({ ts: now(), project: originalName(String(project)), site: String(site), agent: "", result: "signed_out", how: "you", login: "" });
    changed(String(project));
  },
  site_remove: ({ project, site }) => {
    const f = family(String(project));
    const found = f.sites.find((s) => s.site === site && s.belongs === "none");
    if (!found) return;
    if (found.status === "in" && f.browser.mode !== "my-chrome") {
      f.activity.unshift({ ts: now(), project: originalName(String(project)), site: found.site, agent: "", result: "signed_out", how: "you", login: "" });
    }
    f.sites = f.sites.filter((s) => s !== found);
    changed(String(project));
  },
  site_ask_again: ({ project, site }) => setSiteNever(String(project), String(site), false),
  login_check: ({ site, key }): LoginProblems => {
    const problem = String(key).trim() && setupKey(String(key)).problem;
    return {
      ...(/^[^\s-]\S*$/.test(String(site).trim()) ? {} : { site: "Name the site by its address, such as console.acme.dev." }),
      ...(problem ? { key: problem } : {}),
    };
  },
  login_add: (args) => {
    const name = originalName(String(args.project));
    const login = input(args);
    const f = family(name);
    const replaced = replacedLogin(f.sites, login.site, login.username);
    f.sites = f.sites.filter((s) => s !== replaced && !(s.belongs === "none" && s.site === host(login.site)));
    f.sites.unshift(
      row(name, host(login.site), {
        username: login.username,
        loginId: `demo-${nextId++}`,
        belongs: login.share === "only" ? "own" : "shared",
        sharedWith: login.share === "all" ? ["*"] : login.projects,
        rule: login.rule,
        code: login.code,
        item: login.item?.title ?? "",
        status: "",
        checked: 0,
      }),
    );
    changed(name);
  },
  login_edit: (args) => {
    const found = family(String(args.project)).sites.find((s) => s.loginId === args.id);
    const login = input(args);
    if (found) {
      Object.assign(found, {
        site: host(login.site),
        username: login.username,
        rule: login.rule,
        code: login.code,
        item: login.item?.title ?? (login.password ? "" : found.item),
        belongs: login.share === "only" ? "own" : "shared",
        sharedWith: login.share === "all" ? ["*"] : login.projects,
      });
    }
    changed(String(args.project));
  },
  login_remove: ({ project, id }) => {
    const f = family(String(project));
    f.sites = f.sites.filter((s) => s.loginId !== id);
    changed(String(project));
  },
  agent_browser_act: ({ project, action, mode }) => {
    const b = family(String(project)).browser;
    if (action === "open") Object.assign(b, { running: true, keptOpen: true });
    if (action === "stop" || action === "clear") Object.assign(b, { running: false, keptOpen: false, connected: 0 });
    if (action === "use") Object.assign(b, { mode, running: mode === "lpm" ? b.running : false });
    changed(String(project));
    return structuredClone(b);
  },
  chrome_password_settings: () => undefined,
  chrome_import_pick: async ({ project }): Promise<ChromeImportFile> => {
    await wait(500);
    const f = family(String(project));
    const rows = CHROME_EXPORT.map(([site, username]) => ({
      site,
      username,
      saved: f.sites.some((s) => s.site === site && s.username === username && s.mine),
      used: f.sites.some((s) => s.site === site && s.belongs === "none"),
      sensitive: SENSITIVE.test(site),
    }));
    rows.sort((a, b) => Number(b.used) - Number(a.used) || a.site.localeCompare(b.site));
    return { token: "demo", name: "Chrome Passwords.csv", rows };
  },
  chrome_import_save: async ({ project, picks, rule }) => {
    await wait(600);
    const name = originalName(String(project));
    const f = family(name);
    const chosen = picks as { site: string; username: string }[];
    for (const pick of chosen) {
      const found = f.sites.find((s) => importKey(s) === importKey(pick) && s.mine);
      if (found) continue;
      const visited = f.sites.find((s) => s.site === pick.site && s.belongs === "none");
      f.sites = f.sites.filter((s) => s !== visited);
      const sensitive = SENSITIVE.test(pick.site);
      f.sites.push(
        row(name, pick.site, {
          status: "",
          checked: 0,
          ...(visited && { status: visited.status, checked: visited.checked, url: visited.url, lastAgent: visited.lastAgent, lastUsed: visited.lastUsed }),
          username: pick.username,
          loginId: `demo-${nextId++}`,
          rule: sensitive ? "touchId" : (rule as SiteRow["rule"]),
        }),
      );
      f.activity.unshift({ ts: now(), project: name, site: pick.site, agent: "", result: "imported", how: "chrome", login: "own" });
    }
    changed(name);
    return chosen.length;
  },
  signins_stop_everything: () => {
    let count = 0;
    for (const [name, f] of families) {
      Object.assign(f.browser, { running: false, keptOpen: false, connected: 0 });
      for (const site of f.sites) {
        if (site.rule === "always" && site.mine) {
          site.rule = "ask";
          count += 1;
        }
        if (site.status === "in") Object.assign(site, { status: "out", outSince: now() });
      }
      changed(name);
    }
    return count;
  },
};
