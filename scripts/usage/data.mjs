// What the Usage button shows, read from the ping Worker's database (ping/).
//   node scripts/usage/data.mjs            the page's data, as JSON
//   node scripts/usage/data.mjs --label    desktop computers seen today
//   node scripts/usage/data.mjs --svg      the same with today's new installs, as the button's <svg>
// Add --local to read the database `npm run dev` in ping/ writes to.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { back, backQueries } from "./back.mjs";
import { buttonSvg } from "./button.mjs";
import { firstWeek, firstWeekQueries } from "./firstweek.mjs";
import { hourly } from "./hourly.mjs";
import { build } from "./model.mjs";
import { queries, todayQuery } from "./queries.mjs";
import { signInProblem } from "./signin.mjs";

const root = join(import.meta.dirname, "..", "..");
const ping = join(root, "ping");
const wrangler = join(ping, "node_modules", "wrangler", "bin", "wrangler.js");
const where = process.argv.includes("--local") ? "--local" : "--remote";
const now = Date.now();
// lpm stops this command after 15 s.
const until = performance.timeOrigin + 14000;
const today = new Date(now).toISOString().slice(0, 10);

function fail(message) {
  console.error(message);
  process.exit(1);
}

// What wrangler says went wrong: with --json an object, its cause in the last note.
function reason(error) {
  try {
    const { text, notes } = JSON.parse(error.stdout).error;
    return notes?.at(-1)?.text || text;
  } catch {
    const said = `${error.stderr ?? ""}\n${error.stdout ?? ""}`;
    return said.split("\n").map((l) => l.replace(/^[✘▲\s]*(\[ERROR\]\s*)?/, "").trim()).find(Boolean) || String(error.message);
  }
}

// `soft` returns null when the database lacks a table or column a deploy of ping/ adds.
function query(sqls, soft = false) {
  try {
    const out = execFileSync(
      process.execPath,
      [wrangler, "d1", "execute", "lpm-ping", where, "--json", "--command", sqls.join(";\n")],
      { cwd: ping, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: Math.max(1, Math.round(until - Date.now())), maxBuffer: 32 * 1024 * 1024 },
    );
    return JSON.parse(out).map((result) => result.results);
  } catch (error) {
    if (error.code === "ETIMEDOUT") fail("Cloudflare took too long to answer.");
    const why = reason(error);
    if (soft && /no such (table|column)/i.test(why)) return null;
    if (/fetch failed|could not be reached/i.test(why)) fail("Couldn't connect to Cloudflare. Check your internet connection, then try again.");
    fail(/auth|login|token/i.test(why) ? "wrangler isn't signed in: run npx wrangler login in ping/." : why);
  }
}

function releases() {
  try {
    const tags = execFileSync("git", ["for-each-ref", "--format=%(refname:short) %(creatordate:unix)", "refs/tags/v*"], { cwd: root, encoding: "utf8" });
    return tags.split("\n").flatMap((line) => {
      const [, version, at] = /^v(\d+\.\d+\.\d+) (\d+)$/.exec(line) ?? [];
      return version ? [{ version, day: new Date(at * 1000).toISOString().slice(0, 10) }] : [];
    });
  } catch {
    return [];
  }
}

if (!existsSync(wrangler)) fail("wrangler isn't installed: run npm install in ping/.");
if (where === "--remote") {
  const problem = await signInProblem({ wrangler, ping, until });
  if (problem) fail(problem);
}

if (process.argv.includes("--label")) {
  const [[row]] = query([todayQuery(today)]);
  console.log(`${row.n} today`);
  process.exit(0);
}

if (process.argv.includes("--svg")) {
  const [[row]] = query([todayQuery(today)]);
  console.log(buttonSvg(row));
  process.exit(0);
}

const named = (sql, results) => results && Object.fromEntries(Object.keys(sql).map((name, i) => [name, results[i]]));
const sql = queries(today);
const weekSql = firstWeekQueries(today);
const backSql = backQueries(today);
// One wrangler run for all three, and the main board alone until ping/ has the tables.
const all = query([...Object.values(sql), ...Object.values(weekSql), ...Object.values(backSql)], true);
const read = named(sql, all ?? query(Object.values(sql)));
const week = named(weekSql, all?.slice(Object.keys(sql).length));
const ages = named(backSql, all?.slice(Object.keys(sql).length + Object.keys(weekSql).length));
const hours = where === "--remote" ? await hourly({ wrangler, ping, today, until }) : null;
const model = build({ today, now, releases: releases(), hourly: hours, ...read });
console.log(JSON.stringify({ ...model, firstWeek: firstWeek(week, today), back: back(ages, model) }));
