// Renews wrangler's sign-in before a command needs it. Cloudflare takes each
// renewal token once, so a renewal stopped before its reply is saved signs this
// computer out. renew.mjs does it on its own, away from the command that asked,
// which lpm stops with everything it started after 15 s.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// wrangler renews only once the sign-in has run out, so one this close to it
// would run out between this check and wrangler's own.
const CLOSE = 5000;

// When the sign-in runs out, or Infinity when wrangler keeps none here to renew.
export function expiresAt() {
  if (process.env.CLOUDFLARE_API_TOKEN) return Infinity;
  const file = [
    join(homedir(), ".wrangler"),
    process.env.XDG_CONFIG_HOME && join(process.env.XDG_CONFIG_HOME, ".wrangler"),
    join(homedir(), "Library", "Preferences", ".wrangler"),
    join(homedir(), ".config", ".wrangler"),
  ].filter(Boolean).map((dir) => join(dir, "config", "default.toml")).find(existsSync);
  const [, at] = /^expiration_time\s*=\s*"([^"]+)"/m.exec(file ? readFileSync(file, "utf8") : "") ?? [];
  return Date.parse(at) || Infinity;
}

export const runningOut = () => expiresAt() - Date.now() < CLOSE;

const PROBLEMS = {
  refused: "wrangler isn't signed in: run npx wrangler login in ping/.",
  unreachable: "Cloudflare couldn't be reached to renew wrangler's sign-in.",
  waiting: "wrangler's sign-in is still being renewed: try again in a moment.",
};

// What stops wrangler from being used, or null once it's signed in.
export async function signInProblem({ wrangler, ping, until }) {
  if (!runningOut()) return null;
  // The shell leaves at once, so the renewal belongs to no process lpm stops.
  const shell = spawn(
    "/bin/sh",
    ["-c", '"$@" &', "sh", process.execPath, join(import.meta.dirname, "renew.mjs"), wrangler, ping],
    { detached: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  const result = await new Promise((resolve) => {
    let said = "";
    const timer = setTimeout(() => resolve("waiting"), Math.max(0, until - Date.now()));
    const done = (word) => (clearTimeout(timer), resolve(word));
    shell.stdout.on("data", (data) => (said += data));
    shell.stdout.on("close", () => done(said.trim()));
    shell.on("error", () => done("unreachable"));
  });
  shell.stdout?.destroy();
  return result === "ok" ? null : PROBLEMS[result] ?? "wrangler's sign-in couldn't be renewed.";
}
