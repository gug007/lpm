// The links in a project's About, each named from its URL alone (nothing is
// fetched to name one): a ticket's key, "Slack thread", a pull request's
// number, or else the site.

export type AboutLinkKind = "jira" | "linear" | "slack" | "pr" | "issue" | "sentry" | "notion" | "figma" | "web";

export interface AboutLink {
  url: string;
  kind: AboutLinkKind;
  // What the link is in a word or two, for a chip or a row.
  name: string;
  // The same, as a phrase for a tooltip: "AND-1423 in Jira".
  what: string;
  // The site, without "www.", for the letter that stands in for its icon.
  host: string;
  // The site its icon is kept for, host and port, or null for one never asked.
  site: string | null;
}

const URL_RE = /https?:\/\/[^\s<>"'`]+/g;
const TRAILING = /[.,;:!?)\]]+$/;

function hostOf(url: string): string {
  try {
    return new URL(url).host.toLowerCase().replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split(/[/?#]/)[0].toLowerCase().replace(/^www\./, "");
  }
}

export function parseLink(raw: string): AboutLink {
  const url = raw.trim().replace(TRAILING, "");
  const host = hostOf(url);
  const site = iconSite(url);
  const link = (kind: AboutLinkKind, name: string, what: string): AboutLink => ({ url, kind, name, what, host, site });
  let m: RegExpMatchArray | null;
  if ((m = url.match(/linear\.app\/[^/]+\/issue\/([A-Za-z][A-Za-z0-9]*-\d+)/))) {
    const key = m[1].toUpperCase();
    return link("linear", key, `${key} in Linear`);
  }
  if ((m = url.match(/\/browse\/([A-Za-z][A-Za-z0-9]*-\d+)(?:[/?#]|$)/))) {
    const key = m[1].toUpperCase();
    return link("jira", key, `${key} in Jira`);
  }
  if (/(^|\.)slack\.com$/.test(host) && /\/archives\//.test(url)) return link("slack", "Slack thread", "the Slack thread");
  if ((m = url.match(/^https?:\/\/[^/]+\/[^/]+\/[^/]+\/pull\/(\d+)/)) && host === "github.com") {
    return link("pr", `#${m[1]}`, `pull request #${m[1]}`);
  }
  if ((m = url.match(/\/-\/merge_requests\/(\d+)/))) return link("pr", `!${m[1]}`, `merge request !${m[1]}`);
  if ((m = url.match(/^https?:\/\/[^/]+\/[^/]+\/[^/]+\/issues\/(\d+)/)) && host === "github.com") {
    return link("issue", `#${m[1]}`, `issue #${m[1]}`);
  }
  if ((m = url.match(/\/-\/issues\/(\d+)/))) return link("issue", `#${m[1]}`, `issue #${m[1]}`);
  if (/(^|\.)sentry\.io$/.test(host)) return link("sentry", "Sentry", "the Sentry issue");
  if (/(^|\.)notion\.(so|site)$/.test(host)) return link("notion", "Notion", "the Notion page");
  if (/(^|\.)figma\.com$/.test(host)) return link("figma", "Figma", "the Figma file");
  return link("web", host || url, host || url);
}

// A link written as [name](url) goes by that name.
const NAMED = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

// Each link once, in the order the text has them.
export function linksIn(text: string | undefined): AboutLink[] {
  if (!text) return [];
  const names = new Map<string, string>();
  for (const m of text.matchAll(NAMED)) names.set(m[2], m[1].trim());
  const byUrl = new Map<string, AboutLink>();
  for (const m of text.matchAll(URL_RE)) {
    const link = parseLink(m[0]);
    if (link.url.length <= "https://".length || byUrl.has(link.url)) continue;
    const name = names.get(link.url);
    byUrl.set(link.url, name ? { ...link, name, what: name } : link);
  }
  return [...byUrl.values()];
}

// Whether the About says anything besides its links.
export function hasWords(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text.replace(URL_RE, ""));
}

const TILE_GLYPH: Partial<Record<AboutLinkKind, string>> = {
  jira: "J",
  linear: "L",
  slack: "#",
  sentry: "S",
  notion: "N",
  figma: "F",
};

// The letter a link shows until its site's icon loads, or when it has none.
export function linkGlyph(l: AboutLink): string {
  return TILE_GLYPH[l.kind] ?? (l.host.match(/[a-z0-9]/i)?.[0] ?? "↗").toUpperCase();
}

const TILE_COLORS = [
  "var(--accent-blue)",
  "var(--accent-purple)",
  "var(--accent-green)",
  "var(--accent-amber)",
  "var(--accent-cyan)",
  "var(--accent-red)",
];

export function linkTileColor(l: AboutLink): string {
  let h = 0;
  for (const c of l.host) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TILE_COLORS[h % TILE_COLORS.length];
}

// The site an icon is cached for: a link's host and port.
export function iconSite(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.host.toLowerCase();
  } catch {
    return null;
  }
}
