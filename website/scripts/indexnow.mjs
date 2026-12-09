import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";

// The engines fetch https://lpm.cx/<KEY>.txt to check that a submission comes
// from the site's owner, so the key is public on purpose (public/<KEY>.txt).
const KEY = "26b58e8e6a0db0340ddb0201200d4e83";
const HOST = "lpm.cx";
const SITEMAP_URL = `https://${HOST}/sitemap.xml`;
const ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    state: { type: "string" },
    days: { type: "string", default: "2" },
    "dry-run": { type: "boolean", default: false },
  },
});

const readSitemap = async () => {
  const response = await fetch(SITEMAP_URL, {
    headers: { "cache-control": "no-cache" },
  });
  if (!response.ok) throw new Error(`${SITEMAP_URL}: HTTP ${response.status}`);
  const xml = await response.text();
  const pages = {};
  for (const [, block] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1];
    if (loc) pages[loc] = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? "";
  }
  if (Object.keys(pages).length === 0) {
    throw new Error(`${SITEMAP_URL} lists no pages`);
  }
  return pages;
};

// Removed pages go out too, so the engines recrawl them and drop the 404s.
const changedSince = (pages, previous) => [
  ...Object.keys(pages).filter((url) => previous[url] !== pages[url]),
  ...Object.keys(previous).filter((url) => !(url in pages)),
];

const changedWithin = (pages, days) => {
  const since = Date.now() - days * DAY_MS;
  return Object.keys(pages).filter((url) => Date.parse(pages[url]) >= since);
};

const submit = async (urlList) => {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: `https://${HOST}/${KEY}.txt`,
      urlList,
    }),
  });
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow: HTTP ${response.status} ${await response.text()}`);
  }
  return response.status;
};

let urls = positionals;
let pages;
if (urls.length === 0) {
  pages = await readSitemap();
  const previous =
    values.state && existsSync(values.state)
      ? JSON.parse(readFileSync(values.state, "utf8"))
      : null;
  urls = previous
    ? changedSince(pages, previous)
    : changedWithin(pages, Number(values.days));
}

if (urls.length === 0) {
  console.log("No changed pages to submit.");
} else if (values["dry-run"]) {
  console.log(`Would submit ${urls.length}:\n${urls.join("\n")}`);
} else {
  const status = await submit(urls.slice(0, MAX_URLS));
  console.log(`Submitted ${urls.length} (HTTP ${status}):\n${urls.join("\n")}`);
}

if (pages && values.state && !values["dry-run"]) {
  mkdirSync(dirname(values.state), { recursive: true });
  writeFileSync(values.state, JSON.stringify(pages));
}
