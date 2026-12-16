// Where the harness finds the Android and Java tools, and how it runs them.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawn, spawnSync } = require("child_process");

const SDK = process.env.ANDROID_HOME || path.join(os.homedir(), "Library/Android/sdk");
if (fs.existsSync(SDK)) process.env.ANDROID_HOME = SDK; // Gradle looks nowhere else
const BREW_JDK = "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home";

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: "pipe", ...opts });
const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;
const hasJava = () => spawnSync("java", ["-version"]).status === 0;

// Homebrew leaves its JDK off the PATH, and a run lpm starts has only what the shell sets up.
if (!hasJava() && fs.existsSync(BREW_JDK)) {
  process.env.JAVA_HOME = BREW_JDK;
  process.env.PATH = `${BREW_JDK}/bin:${process.env.PATH}`;
}

const sdkTool = (...p) => path.join(SDK, ...p);
const ADB = sdkTool("platform-tools/adb");
const ANDROID_CLI = sdkTool("cmdline-tools/latest/bin/android");
const AVDMANAGER = sdkTool("cmdline-tools/latest/bin/avdmanager");
const simctl = (...args) => run("xcrun", ["simctl", ...args]);
const adb = (serial, ...args) => run(ADB, ["-s", serial, ...args]);

function emulatorSerial(avd) {
  const serials = run(ADB, ["devices"]).split("\n").map((l) => l.split("\t")).filter(([s, st]) => /^emulator-/.test(s) && st === "device").map(([s]) => s);
  return serials.find((s) => {
    try { return adb(s, "emu", "avd", "name").split(/\r?\n/)[0].trim() === avd; } catch { return false; }
  });
}

// Returns once the emulator has booted.
function startEmulator(avd, headless) {
  if (fs.existsSync(ANDROID_CLI)) {
    run(ANDROID_CLI, ["emulator", "start", ...(headless ? ["--headless"] : []), avd], { stdio: ["ignore", "ignore", "inherit"] });
    return emulatorSerial(avd);
  }
  spawn(sdkTool("emulator/emulator"), ["-avd", avd, ...(headless ? ["-no-window"] : [])], { detached: true, stdio: "ignore" }).unref();
  const until = Date.now() + 5 * 60 * 1000;
  while (Date.now() < until) {
    spawnSync("sleep", ["2"]);
    const serial = emulatorSerial(avd);
    try {
      if (serial && adb(serial, "shell", "getprop", "sys.boot_completed").trim() === "1") return serial;
    } catch {}
  }
  return undefined;
}

module.exports = { SDK, ADB, ANDROID_CLI, AVDMANAGER, adb, emulatorSerial, has, hasJava, run, sdkTool, simctl, startEmulator };
