// How a day fills up: the ping Worker's writes to its database in each UTC
// hour of the last 30 days, from Cloudflare's query analytics, read with the
// account wrangler is signed in to. Read once a day; null when they can't be.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { add } from "./dates.mjs";
import { signInProblem } from "./signin.mjs";

const API = "https://api.cloudflare.com/client/v4";
const DAYS = 30;
const RETRY_AFTER = 3600000;
// The popup gives its command 15 s, and the database query comes first.
const WITHIN = 6000;
const saved = join(tmpdir(), "lpm-usage-hourly.json");

function headers(wrangler, ping) {
  const auth = JSON.parse(execFileSync(process.execPath, [wrangler, "auth", "token", "--json"], {
    cwd: ping, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: WITHIN,
  }));
  const signed = auth.type === "api_key" ? { "X-Auth-Key": auth.key, "X-Auth-Email": auth.email } : { Authorization: `Bearer ${auth.token}` };
  return { ...signed, "Content-Type": "application/json" };
}

async function call(path, headers, signal, body) {
  const response = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal,
  });
  const json = await response.json();
  if (!response.ok || json.errors?.length) throw new Error(`${path}: ${response.status}`);
  return json;
}

async function read({ wrangler, ping, today, until }) {
  const problem = await signInProblem({ wrangler, ping, until });
  if (problem) throw new Error(problem);
  const database = /"database_id":\s*"([^"]+)"/.exec(readFileSync(join(ping, "wrangler.jsonc"), "utf8"))[1];
  const signed = headers(wrangler, ping);
  const signal = AbortSignal.timeout(WITHIN);
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || (await call("/accounts", signed, signal)).result[0].id;
  const { data } = await call("/graphql", signed, signal, {
    query: `query ($account: string, $filter: ZoneWorkersRequestsFilter_InputObject) {
      viewer { accounts(filter: { accountTag: $account }) {
        d1QueriesAdaptiveGroups(limit: 10000, filter: $filter) { count dimensions { datetimeHour } } } } }`,
    variables: {
      account,
      filter: {
        databaseId: database, query_like: "INSERT INTO counts%",
        datetimeHour_geq: `${add(today, -DAYS)}T00:00:00Z`, datetimeHour_lt: `${today}T00:00:00Z`,
      },
    },
  });
  const days = {};
  for (const { count, dimensions } of data.viewer.accounts[0].d1QueriesAdaptiveGroups) {
    const day = dimensions.datetimeHour.slice(0, 10);
    (days[day] ??= Array(24).fill(0))[Number(dimensions.datetimeHour.slice(11, 13))] += count;
  }
  return days;
}

export async function hourly(options) {
  try {
    const last = JSON.parse(readFileSync(saved, "utf8"));
    if (last.today === options.today && (last.days || Date.now() - last.at < RETRY_AFTER)) return last.days;
  } catch {}
  const days = await read(options).catch(() => null);
  try {
    writeFileSync(saved, JSON.stringify({ today: options.today, at: Date.now(), days }));
  } catch {}
  return days;
}
