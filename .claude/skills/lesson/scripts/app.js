// Launches the lpm desktop app (a debug build) on its own data directory and
// talks to its lesson control socket: run JavaScript in the main webview, place
// the window, read its screen rectangle.
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { sleep } = require("./words");

const REPO = path.resolve(__dirname, "../../../..");
const APP_BIN =
  process.env.LPM_APP || path.join(REPO, "desktop/frontend/src-tauri/target/debug/lpm-desktop");
const DEV_URL = "http://127.0.0.1:9245/";
const FRONTEND = path.join(REPO, "desktop/frontend");

async function devServerUp(url = DEV_URL) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

// A cold server builds ~2000 modules on the app's first load, slowly enough
// for the first control calls to time out; request them all up front.
async function warmDevServer(url = DEV_URL, entry = "/src/main.tsx") {
  const seen = new Set();
  const queue = [entry];
  const spec = /(?:import|export)[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s*["']([^"']+)["']/g;
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    let text;
    try {
      text = await (await fetch(new URL(p, url), { signal: AbortSignal.timeout(30000) })).text();
    } catch {
      continue;
    }
    for (const m of text.matchAll(spec)) {
      const next = m[1] || m[2] || m[3];
      if (next?.startsWith("/")) queue.push(next);
    }
  }
  return seen.size;
}

// The debug binary loads its UI from Vite; start it when nothing answers. The
// one started here doesn't watch files, so edits during a take can't reload the
// app; a `tauri dev` already serving the port still does (close it first).
// `server` points this at another build of the UI (the demo, demoapp.js).
async function ensureDevServer(log, pidFile, server = {}) {
  const { url = DEV_URL, config = path.join(__dirname, "vite.lesson.config.mjs"), entry, name = "frontend dev server" } = server;
  if (await devServerUp(url)) {
    log(`using the running ${name}: an edit under desktop/frontend/src reloads the app mid-take`);
    return null;
  }
  log(`starting the ${name} (no file watching)`);
  const vite = spawn("npx", ["vite", "--config", config], { cwd: FRONTEND, stdio: "ignore", detached: true });
  // take.sh stops it from this file if node itself is killed.
  if (pidFile) fs.writeFileSync(pidFile, String(vite.pid));
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await devServerUp(url)) {
      log(`warmed ${await warmDevServer(url, entry)} frontend modules`);
      return vite;
    }
  }
  try {
    process.kill(-vite.pid, "SIGTERM");
  } catch {
    // already gone
  }
  if (pidFile) fs.rmSync(pidFile, { force: true });
  throw new Error(`the ${name} never answered at ${url}`);
}

class Control {
  constructor(sock) {
    this.sock = sock;
    this.next = 1;
    this.pending = new Map();
    this.buf = "";
    sock.setEncoding("utf8");
    sock.on("data", (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        const p = this.pending.get(msg.id);
        if (!p) continue;
        this.pending.delete(msg.id);
        msg.ok ? p.resolve(msg.value) : p.reject(new Error(String(msg.value)));
      }
    });
    sock.on("close", () => {
      for (const p of this.pending.values()) p.reject(new Error("lesson control socket closed"));
      this.pending.clear();
    });
  }

  call(op, params = {}, timeout = 15000) {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`lesson control: ${op} timed out`));
      }, timeout);
      this.pending.set(id, {
        resolve: (v) => (clearTimeout(t), resolve(v)),
        reject: (e) => (clearTimeout(t), reject(e)),
      });
      this.sock.write(JSON.stringify({ id, op, ...params }) + "\n");
    });
  }

  // `fn` runs in the page with `args` (JSON) and its return value comes back.
  async evaluate(fn, ...args) {
    const js = typeof fn === "function" ? `return (${fn.toString()})(...${JSON.stringify(args)});` : fn;
    const v = await this.call("eval", { js });
    return v == null ? null : JSON.parse(v);
  }
}

function connect(sockPath) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection(sockPath);
    s.once("connect", () => resolve(new Control(s)));
    s.once("error", reject);
  });
}

// A take started from inside a Claude Code session would otherwise hand the
// agent it records that session's markers, and Claude then runs as a child
// session with transcript saving off.
// A take started from a terminal inside lpm also carries that pane's LPM_*
// identity; a terminal the lesson app opens without its own (the Claude sign-in
// one) would report usage and status to the user's real lpm through it. A pane
// pinned to a Claude account exports its config dir, which would record the
// lesson on that account; API keys would switch the agents to API billing.
const HOST_ONLY = /^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CONFIG_DIR$|CLAUDE_SECURESTORAGE_CONFIG_DIR$|LPM_|ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL|MODEL)$|OPENAI_API_KEY$|CURSOR_API_KEY$|META_API_KEY$)/;

function hostEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !HOST_ONLY.test(k)));
}

// An app left behind by an interrupted take (or a manual launch on the lesson
// directory) would contend with the new one for the data dir and its sockets.
async function quitStale(sockPath, log) {
  if (!fs.existsSync(sockPath)) return;
  try {
    const old = await connect(sockPath);
    await old.call("ping", {}, 1500);
    log("a previous lesson app is still running; asking it to quit");
    await old.call("quit", {}, 3000).catch(() => {});
    old.sock.destroy();
    await sleep(800);
  } catch {
    // nothing listening
  }
}

// `env` is applied after the scrub, so a lesson can still hand the app a
// Claude variable of its own (lesson.json "env").
async function launchApp({ lpmDir, env = {}, log = () => {} }) {
  if (!fs.existsSync(APP_BIN)) {
    throw new Error(`no debug app at ${APP_BIN}; build it with \`npm run tauri dev\` in desktop/frontend (or set LPM_APP)`);
  }
  const vitePid = path.join(lpmDir, "vite.pid");
  const vite = await ensureDevServer(log, vitePid);
  const sockPath = path.join(lpmDir, "lesson.sock");
  await quitStale(sockPath, log);
  fs.rmSync(sockPath, { force: true });
  const logFile = fs.openSync(path.join(lpmDir, "app.log"), "a");
  const proc = spawn(APP_BIN, [], {
    env: {
      ...hostEnv(),
      ...(process.env.LESSON_CLAUDE_CONFIG_DIR ? { CLAUDE_CONFIG_DIR: process.env.LESSON_CLAUDE_CONFIG_DIR } : {}),
      ...env,
      LPM_DIR: lpmDir,
      LPM_LESSON_SOCKET: sockPath,
      HOME: os.homedir(),
    },
    stdio: ["ignore", logFile, logFile],
  });
  const stopVite = () => {
    if (!vite) return;
    try {
      process.kill(-vite.pid, "SIGTERM");
    } catch {
      // already gone
    }
    fs.rmSync(vitePid, { force: true });
  };
  // A launch that never gets to a working app leaves nothing running.
  const giveUp = (message) => {
    if (proc.exitCode == null) proc.kill("SIGKILL");
    stopVite();
    return new Error(message);
  };
  let control = null;
  for (let i = 0; i < 100 && !control; i++) {
    await sleep(200);
    if (proc.exitCode != null) throw giveUp(`the app exited early (code ${proc.exitCode}); see ${lpmDir}/app.log`);
    if (!fs.existsSync(sockPath)) continue;
    try {
      control = await connect(sockPath);
      await control.call("ping", {}, 3000);
    } catch {
      control = null;
    }
  }
  if (!control) throw giveUp("the app never opened its lesson control socket (is this a debug build?)");
  // The webview answers `eval` only once the page has loaded, and the UI is
  // usable once the sidebar has rendered its Add project button.
  for (let i = 0; i < 150; i++) {
    try {
      if ((await control.evaluate(() => !!document.querySelector('button[title="Add project"]'))) === true) break;
    } catch {
      // not loaded yet
    }
    await sleep(200);
  }
  let closing = null;
  return {
    control,
    proc,
    ui: vite ? "lesson dev server" : "running tauri dev server",
    // The app gets up to 5 s to run its own exit (it tears down a dozen
    // subsystems) before it is killed. Safe to call again.
    close() {
      closing =
        closing ||
        (async () => {
          try {
            await control.call("quit", {}, 3000);
          } catch {
            // already gone
          }
          const exited = proc.exitCode != null || (await Promise.race([new Promise((r) => proc.once("exit", () => r(true))), sleep(5000).then(() => false)]));
          if (!exited && proc.exitCode == null) proc.kill("SIGKILL");
          stopVite();
        })();
      return closing;
    },
  };
}

module.exports = { launchApp, quitStale, hostEnv, ensureDevServer, APP_BIN, FRONTEND, REPO };
