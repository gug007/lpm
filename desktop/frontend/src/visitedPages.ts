import { readLocalJson, writeLocalJson } from "./localJson";
import { ownPageUrl } from "./peer/projectPorts";

// The pages each project's browser tabs have opened, for the address field to
// suggest. Kept on this computer, by project, and gone with the project.
export interface VisitedPage {
  url: string;
  title: string;
  visits: number;
  last: number;
}

const LIMIT = 200;
const MAX_URL = 2000;
const MAX_TITLE = 200;

const key = (projectName: string) => `lpm:visitedPages:${projectName}`;

const isPage = (v: unknown): v is VisitedPage => {
  const page = v as VisitedPage | null;
  return (
    typeof page?.url === "string" &&
    typeof page.title === "string" &&
    typeof page.visits === "number" &&
    typeof page.last === "number"
  );
};

export function visitedPages(projectName: string): VisitedPage[] {
  return readLocalJson(key(projectName), (v) => (Array.isArray(v) ? v.filter(isPage) : undefined), []);
}

export const mostUsed = (a: VisitedPage, b: VisitedPage) => b.visits - a.visits || b.last - a.last;

function ownUrl(projectName: string, url: string): string | null {
  if (url.length > MAX_URL) return null;
  try {
    const at = new URL(url);
    if (!/^https?:$/.test(at.protocol) || at.username || at.password) return null;
    // What was searched for is no page of the project.
    if (/(^|\.)google\.[a-z.]+$/.test(at.hostname) && at.pathname === "/search") return null;
    return ownPageUrl(projectName, at.href);
  } catch {
    return null;
  }
}

/** Counts one more opening of a page. */
export function recordVisit(projectName: string, url: string, now = Date.now()): void {
  const own = ownUrl(projectName, url);
  if (!own) return;
  const pages = visitedPages(projectName);
  const page = pages.find((p) => p.url === own) ?? { url: own, title: "", visits: 0, last: 0 };
  const next = { ...page, visits: page.visits + 1, last: now };
  const rest = pages.filter((p) => p.url !== own).sort(mostUsed);
  // The page just opened stays, however many are used more.
  writeLocalJson(key(projectName), [next, ...rest.slice(0, LIMIT - 1)].sort(mostUsed));
}

/** Takes back the last opening of a page, which turned out not to be there. */
export function unrecordVisit(projectName: string, url: string): void {
  const own = ownUrl(projectName, url);
  const pages = visitedPages(projectName);
  if (!own || !pages.some((p) => p.url === own)) return;
  writeLocalJson(
    key(projectName),
    pages.map((p) => (p.url === own ? { ...p, visits: p.visits - 1 } : p)).filter((p) => p.visits > 0),
  );
}

export function nameVisit(projectName: string, url: string, title: string): void {
  const own = ownUrl(projectName, url);
  const name = title.trim().slice(0, MAX_TITLE);
  const pages = visitedPages(projectName);
  if (!own || !name || !pages.some((p) => p.url === own && p.title !== name)) return;
  writeLocalJson(
    key(projectName),
    pages.map((p) => (p.url === own ? { ...p, title: name } : p)),
  );
}

export function forgetVisit(projectName: string, url: string): void {
  writeLocalJson(
    key(projectName),
    visitedPages(projectName).filter((p) => p.url !== url),
  );
}

export function forgetVisits(projectName: string): void {
  try {
    localStorage.removeItem(key(projectName));
  } catch {
    /* storage unavailable: there was nothing kept */
  }
}
