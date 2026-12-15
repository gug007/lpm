// One renewal of wrangler's sign-in, started by signin.mjs, which reads the word
// this prints: ok, refused or unreachable.
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";
import { expiresAt, runningOut } from "./signin.mjs";

const [wrangler, ping] = process.argv.slice(2);

// A lock the system lets go of by itself, however this process ends.
const turn = new DatabaseSync(join(tmpdir(), "lpm-usage-signin.db"));
turn.exec("PRAGMA busy_timeout = 120000; BEGIN EXCLUSIVE");

function renew() {
  // whoami renews first, and unlike `auth token` says when Cloudflare couldn't be
  // reached. No timeout: wrangler gives up on Cloudflare by itself after 30 s.
  const run = spawnSync(process.execPath, [wrangler, "whoami", "--json"], {
    cwd: ping, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  if (run.status === 0 || !runningOut()) return "ok";
  return /could not be reached/i.test(run.stdout + run.stderr) ? "unreachable" : "refused";
}

let result = "ok";
if (runningOut()) {
  await sleep(Math.max(0, expiresAt() - Date.now()) + 50);
  result = renew();
}
turn.close();
console.log(result);
