#!/usr/bin/env node
// `npm run tauri`: the Tauri CLI, except that `dev` moves the frontend dev
// server off build.devUrl's port when something already listens there — a
// duplicate of this project, or a test instance's Vite — instead of failing
// with "Port 9245 is already in use". vite.config.ts takes the port from
// LPM_DEV_PORT; the app gets the matching devUrl through --config.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "desktop", "frontend");
const cli = createRequire(join(frontendDir, "package.json"))("@tauri-apps/cli");

function canListen(host, port) {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen(port, host, () => server.close(() => done(true)));
  });
}

async function devPortArgs() {
  const conf = JSON.parse(readFileSync(join(frontendDir, "src-tauri", "tauri.conf.json"), "utf8"));
  const url = new URL(conf.build.devUrl);
  const preferred = Number(url.port);
  if (await canListen(url.hostname, preferred)) return [];
  // From +10 so the demo server's port, the next one up, stays free.
  for (let port = preferred + 10; port < preferred + 30; port++) {
    if (!(await canListen(url.hostname, port))) continue;
    console.log(`tauri dev: port ${preferred} is in use, so the dev server runs on ${port}`);
    process.env.LPM_DEV_PORT = String(port);
    url.port = String(port);
    return ["--config", JSON.stringify({ build: { devUrl: url.origin } })];
  }
  return [];
}

const args = process.argv.slice(2);
const command = args.findIndex((arg) => !arg.startsWith("-"));
if (args[command] === "dev") args.splice(command + 1, 0, ...(await devPortArgs()));

cli.run(args, "npm run tauri").catch((err) => {
  cli.logError(err.message);
  process.exit(1);
});
