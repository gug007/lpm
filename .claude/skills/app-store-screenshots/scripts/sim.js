// Simulators for the capture: found (or created) by name, set to US English so
// the clock reads 9:41, a full non-charging battery, the screenshot build
// installed. Each shot is a fresh launch with LPM_SHOT_ROUTE, then simctl's
// native-resolution screenshot.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { CACHE, PHONE_APP, WATCH_APP } = require("./paths");
const { sleep, today941, zoneFor941, await941 } = require("./clock");

const STATE = path.join(CACHE, "booted.json");
// Minutes a Watch gets to boot and launch before it turns 9:41, and then a second try.
const LEADS = [3, 6];

const simctl = (args, opts = {}) => execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8", ...opts });

function findDevice(name) {
  const { devices } = JSON.parse(simctl(["list", "devices", "available", "-j"]));
  const runtimes = Object.keys(devices).filter((r) => /iOS|watchOS/.test(r)).sort().reverse();
  for (const r of runtimes) {
    const d = devices[r].find((x) => x.name === name);
    if (d) return d;
  }
  return null;
}

function createDevice(name) {
  const { devicetypes } = JSON.parse(simctl(["list", "devicetypes", "-j"]));
  const type = devicetypes.find((t) => t.name === name);
  if (!type) throw new Error(`no simulator device type named "${name}" (xcrun simctl list devicetypes)`);
  const { runtimes } = JSON.parse(simctl(["list", "runtimes", "-j"]));
  const runtime = runtimes.filter((r) => r.isAvailable &&
    (r.supportedDeviceTypes || []).some((t) => t.identifier === type.identifier)).pop();
  if (!runtime) throw new Error(`no installed simulator runtime runs "${name}" (xcodebuild -downloadAllPlatforms)`);
  simctl(["create", name, type.identifier, runtime.identifier]);
  return findDevice(name);
}

function readBooted() {
  try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch { return []; }
}

function noteBooted(udid) {
  const booted = readBooted();
  if (!booted.includes(udid)) fs.writeFileSync(STATE, JSON.stringify([...booted, udid]));
}

function boot(udid, env = {}) {
  try { simctl(["boot", udid], { stdio: "pipe", env: { ...process.env, ...env } }); } catch (e) {
    if (!/current state: Booted/.test(String(e.stderr))) throw e;
  }
  simctl(["bootstatus", udid, "-b"], { stdio: "pipe" });
}

function shutdown(udid) {
  try { simctl(["shutdown", udid], { stdio: "pipe" }); } catch (e) {
    if (!/current state: Shutdown/.test(String(e.stderr))) throw e;
  }
}

function terminate(udid, bundle) {
  try { simctl(["terminate", udid, bundle], { stdio: "pipe" }); } catch {}
}

/** The status bar of a store picture. A Watch has none to set. */
function dress(udid) {
  simctl(["status_bar", udid, "override", "--time", today941(), "--dataNetwork", "wifi", "--wifiMode", "active",
    "--wifiBars", "3", "--cellularMode", "active", "--cellularBars", "4", "--operatorName", "",
    "--batteryState", "discharging", "--batteryLevel", "100"]);
  simctl(["ui", udid, "appearance", "light"]);
}

function prepare(name, app = PHONE_APP, { log = console.log } = {}) {
  if (!fs.existsSync(app.path)) throw new Error("no screenshot build yet: run `build` first");
  const device = findDevice(name) || createDevice(name);
  const udid = device.udid;
  if (device.state !== "Booted") noteBooted(udid);
  boot(udid);
  let locale = "";
  try { locale = simctl(["spawn", udid, "defaults", "read", "-g", "AppleLocale"], { stdio: "pipe" }).trim(); } catch {}
  if (locale !== "en_US") {
    log(`${name}: switching to US English (reboots the simulator)`);
    simctl(["spawn", udid, "defaults", "write", "-g", "AppleLocale", "en_US"]);
    simctl(["spawn", udid, "defaults", "write", "-g", "AppleLanguages", "-array", "en-US"]);
    simctl(["spawn", udid, "defaults", "write", "-g", "AppleICUForce24HourTime", "-bool", "false"]);
    shutdown(udid);
    boot(udid);
  }
  if (app === PHONE_APP) dress(udid);
  terminate(udid, app.bundle);
  simctl(["install", udid, app.path]);
  // The first launch after an install is slow enough that a shot catches placeholders.
  simctl(["launch", udid, app.bundle], { stdio: "pipe" });
  sleep(5);
  terminate(udid, app.bundle);
  log(`${name} ready (${udid})`);
  return udid;
}

function screenshot(udid, display, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  simctl(["io", udid, "screenshot", ...(display ? [`--display=${display}`] : []), out], { stdio: "pipe" });
}

function launch(udid, app, route, wait) {
  simctl(["launch", "--terminate-running-process", udid, app.bundle], {
    env: { ...process.env, SIMCTL_CHILD_LPM_SHOT_ROUTE: route }, stdio: "pipe",
  });
  sleep(wait);
}

function capture(udid, route, out, { wait, display, lockScreen }) {
  launch(udid, PHONE_APP, route, wait);
  if (lockScreen) showLockScreen(udid);
  screenshot(udid, display, out);
}

function captureWatch(udid, route, out, wait) {
  for (const lead of LEADS) {
    const { tz, at } = zoneFor941(lead);
    noteBooted(udid);
    shutdown(udid);
    boot(udid, { SIMCTL_CHILD_TZ: tz });
    launch(udid, WATCH_APP, route, wait);
    if (await941(at)) return screenshot(udid, null, out);
  }
  throw new Error(`${udid}: too slow to be ready by 9:41, try again when the Mac is less busy`);
}

/** Shows the Lock Screen. simctl has no gestures, so a UI driver pulls it down. */
function showLockScreen(udid) {
  try {
    execFileSync("maestro", ["--device", udid, "test", "--test-output-dir", path.join(CACHE, "maestro"),
      path.join(__dirname, "lock-screen.yaml")], { cwd: CACHE, stdio: "pipe" });
  } catch (e) {
    throw new Error(`could not show the Lock Screen with maestro (${e.code || "it needs Java: set JAVA_HOME"})\n${e.stdout || ""}`);
  }
}

function lit(file, [w, h]) {
  const size = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], { encoding: "utf8" });
  const [pw, ph] = [/pixelWidth: (\d+)/, /pixelHeight: (\d+)/].map((re) => Number(size.match(re)[1]));
  if (pw !== w || ph !== h) return false;
  const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", "scale=8:8,format=gray", "-f", "rawvideo", "-"]);
  return pixels.some((v) => v > 0);
}

// iPhone Duo boots closed, and simctl can't fold it: only Device Hub's bottom bar sets its
// pose, and the display of the other pose stays dark (or turned, until rotated to portrait).
function awaitDisplay(udid, name, display, size, pose, { log = console.log } = {}) {
  const probe = path.join(CACHE, "probe.png");
  for (let i = 0; i < 150; i++) {
    screenshot(udid, display, probe);
    if (lit(probe, size)) {
      // A launch while the device is still folding comes up on placeholders.
      if (i > 0) sleep(3);
      return;
    }
    if (i === 0) log(`${name}: set it to ${pose}, in portrait, in Device Hub (bottom bar) — waiting`);
    sleep(2);
  }
  throw new Error(`${name}: display ${display} never showed a ${size.join("x")} picture`);
}

function cleanup(names, { log = console.log } = {}) {
  const booted = readBooted();
  for (const name of names) {
    const d = findDevice(name);
    if (!d || d.state !== "Booted") continue;
    try { simctl(["status_bar", d.udid, "clear"], { stdio: "pipe" }); } catch {}
    terminate(d.udid, PHONE_APP.bundle);
    if (booted.includes(d.udid)) {
      shutdown(d.udid);
      log(`shut down ${d.name}`);
    }
  }
  fs.rmSync(STATE, { force: true });
  fs.rmSync(path.join(CACHE, "maestro"), { recursive: true, force: true });
}

module.exports = { prepare, capture, captureWatch, awaitDisplay, cleanup, findDevice };
