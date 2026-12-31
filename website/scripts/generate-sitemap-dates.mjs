import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Writes each page's last change from git into lib/sitemap-dates.json. Every
// deploy runs it with --deploy, which does nothing outside Vercel. When git's
// history can't be had there, pages keep the dates the live sitemap gives them,
// so the site still ships.
//
//   node scripts/generate-sitemap-dates.mjs [--deploy]

const REPO_URL = "https://github.com/gug007/lpm.git";

const SITE_URL = "https://lpm.cx";
const FETCH_TIMEOUT_MS = 60_000;

const deploying = process.argv.includes("--deploy");
if (deploying && !process.env.VERCEL) process.exit(0);

const websiteDir = dirname(dirname(fileURLToPath(import.meta.url)));
const appDir = join(websiteDir, "app");
const outFile = join(websiteDir, "lib", "sitemap-dates.json");

const git = (args, options) =>
  execFileSync("git", args, {
    cwd: websiteDir,
    encoding: "utf8",
    ...options,
  }).trim();

// Vercel and CI clone only the newest commits, which would date every older
// page by the oldest commit they have.
const fetchHistory = () => {
  if (git(["rev-parse", "--is-shallow-repository"]) !== "true") return;
  const head = git(["rev-parse", "HEAD"]);
  git(["fetch", "--quiet", "--unshallow", "--filter=blob:none", REPO_URL, head], {
    timeout: FETCH_TIMEOUT_MS,
  });
};

// Dynamic routes like /docs/[slug] have no single URL; app/sitemap.ts lists
// their pages from the data behind them.
const isDynamic = (dir) => relative(appDir, dir).includes("[");

const routeDirs = [];
const walk = (dir) => {
  const entries = readdirSync(dir, { withFileTypes: true });
  if (
    !isDynamic(dir) &&
    entries.some((entry) => entry.isFile() && entry.name === "page.tsx")
  ) {
    routeDirs.push(dir);
  }
  for (const entry of entries) {
    if (entry.isDirectory()) walk(join(dir, entry.name));
  }
};
walk(appDir);

const routeFor = (dir) => {
  const rel = relative(appDir, dir);
  return rel === "" ? "/" : `/${rel.split(sep).join("/")}`;
};

const hasRouteWithin = (dir) =>
  readdirSync(dir, { withFileTypes: true }).some((entry) =>
    entry.isFile()
      ? entry.name === "page.tsx"
      : hasRouteWithin(join(dir, entry.name)),
  );

// Drafts, research notes and social cards don't change what a page says.
const isContent = (name) =>
  !name.endsWith(".md") &&
  !name.startsWith("opengraph-image") &&
  name !== "_research";

// Shared components whose copy renders on a route as if it were its own.
const SHARED = [
  { prefix: "/vs/", paths: [join(websiteDir, "components", "vs")] },
  {
    prefix: "/stacks",
    paths: [
      join(appDir, "stacks", "[stack]"),
      join(websiteDir, "lib", "stacks"),
      join(websiteDir, "lib", "stacks-detected.json"),
    ],
  },
  {
    prefix: "/terminal-for-",
    paths: [join(websiteDir, "components", "os-terminal")],
  },
  {
    prefix: "/docs",
    paths: [
      join(appDir, "docs", "[slug]"),
      join(websiteDir, "components", "config"),
      join(websiteDir, "components", "docs"),
    ],
  },
];

// Nested route dirs are excluded so e.g. /vs/* edits don't restamp /vs.
const contentPathsFor = (dir) => {
  if (dir === appDir) {
    return [join(appDir, "page.tsx"), join(websiteDir, "components", "home")];
  }
  const route = routeFor(dir);
  const shared = SHARED.filter(({ prefix }) => route.startsWith(prefix)).flatMap(
    ({ paths }) => paths,
  );
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => isContent(entry.name))
    .filter((entry) => entry.isFile() || !hasRouteWithin(join(dir, entry.name)))
    .map((entry) => join(dir, entry.name))
    .concat(shared);
};

// Pages that render their own "Last updated" line keep that date.
const OVERRIDES = {
  "/privacy": "2026-09-23",
  "/terms": "2026-04-17",
};

const now = new Date();
const today = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join("-");

const dateFor = (dir) => {
  const paths = contentPathsFor(dir).map((p) => relative(websiteDir, p));
  if (git(["status", "--porcelain", "--", ...paths]) !== "") return today;
  const committed = git(["log", "-1", "--format=%cs", "--", ...paths]);
  if (!committed) {
    throw new Error(`No git history for sitemap route paths: ${paths.join(", ")}`);
  }
  return committed;
};

const liveDates = async () => {
  const response = await fetch(`${SITE_URL}/sitemap.xml`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`sitemap.xml answered ${response.status}`);
  const entries = (await response.text()).matchAll(
    /<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})/g,
  );
  return Object.fromEntries(
    [...entries].map(([, url, date]) => [new URL(url).pathname, date]),
  );
};

const lastKnownDates = async () => {
  const stored = JSON.parse(readFileSync(outFile, "utf8"));
  const live = await liveDates().catch((error) => {
    console.warn(`Sitemap dates: no live sitemap either. ${error.message}`);
    return {};
  });
  return (dir) => live[routeFor(dir)] ?? stored[routeFor(dir)] ?? today;
};

const datesFrom = (dateOf) =>
  Object.fromEntries(
    routeDirs
      .map((dir) => [routeFor(dir), OVERRIDES[routeFor(dir)] ?? dateOf(dir)])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

let dates;
try {
  fetchHistory();
  dates = datesFrom(dateFor);
} catch (error) {
  if (!deploying) throw error;
  console.warn(`Sitemap dates: keeping the last known ones. ${error.message}`);
  dates = datesFrom(await lastKnownDates());
}

writeFileSync(outFile, `${JSON.stringify(dates, null, 2)}\n`);
console.log(
  `Wrote ${Object.keys(dates).length} route dates to ${relative(websiteDir, outFile)}`,
);
