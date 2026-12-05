// A take on the desktop UI's demo build (desktop/frontend/src/demo, the one the
// website's interactive demos run) in headless Chromium, for a lesson that
// leaves the Mac alone: no real pointer, keyboard, data directory, agents or
// screen capture. The page answers the calls the lesson app does
// (`control.evaluate`, `control.call`), takes clicks and keys as Playwright's
// input events (`input`, which AppStage prefers over the real pointer), and is
// recorded through its own screencast at the window's size in Retina pixels,
// so the stage, the timeline and the render take it as they take the app.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { chromium, CHROME } = require("./browser");
const { ensureDevServer } = require("./app");
const { CACHE } = require("./helpers");
const { Recorder } = require("./recorder");
const { AppStage } = require("./appstage");
const { frameBox } = require("./compose");
const { OUT, FRAME, ZOOM } = require("./stage");
const { runBeats, waitForFrames, blinkTick, appStamp, GAP_MS, LEAD_MS, TAIL_MS } = require("./record");
const { onTeardown } = require("./teardown");
const { sleep } = require("./words");

const DEMO_URL = "http://127.0.0.1:9246/";
const SCALE = 2;
// take.sh stops the demo server from this file if node itself is killed.
const DEMO_PID = path.join(CACHE, "demo-vite.pid");
const SERVER = {
  url: DEMO_URL,
  config: path.join(__dirname, "vite.demo.lesson.config.mjs"),
  entry: "/src/demo/main.ts",
  name: "demo dev server",
};
const KEY_NAMES = { cmd: "Meta", shift: "Shift", alt: "Alt", ctrl: "Control", return: "Enter", enter: "Enter", esc: "Escape", escape: "Escape", tab: "Tab", space: "Space", delete: "Backspace", down: "ArrowDown", up: "ArrowUp", left: "ArrowLeft", right: "ArrowRight" };

// The page looks the way the app would on this Mac.
function macAppearance() {
  if (process.platform !== "darwin") return "light";
  try {
    return /dark/i.test(execFileSync("defaults", ["read", "-g", "AppleInterfaceStyle"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) ? "dark" : "light";
  } catch {
    return "light";
  }
}

function stopServer(vite) {
  if (!vite) return;
  try {
    process.kill(-vite.pid, "SIGTERM");
  } catch {
    // already gone
  }
  fs.rmSync(DEMO_PID, { force: true });
}

// A screencast sends CSS pixels under Playwright's viewport emulation, so the
// browser itself runs at Retina scale with no emulated viewport, and its
// window is sized until the page inside is `w`×`h` points.
async function sizeWindow(page, cdp, windowId, w, h) {
  for (let i = 0; i < 4; i++) {
    const [iw, ih] = await page.evaluate(() => [innerWidth, innerHeight]);
    if (iw === w && ih === h) return;
    const { bounds } = await cdp.send("Browser.getWindowBounds", { windowId });
    await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal", width: bounds.width + w - iw, height: bounds.height + h - ih } });
    await sleep(150);
  }
  const [iw, ih] = await page.evaluate(() => [innerWidth, innerHeight]);
  throw new Error(`the demo page stays ${iw}x${ih}, not ${w}x${h}`);
}

// `query` picks the demo's data: `seed=sample` (the default) is the sample
// workspace, `&omit=a,b` leaves projects out, anything else a fresh install.
async function launchDemo({ size, query = "seed=sample", colorScheme = macAppearance(), log = () => {} }) {
  fs.mkdirSync(CACHE, { recursive: true });
  const vite = await ensureDevServer(log, DEMO_PID, SERVER);
  let browser = null;
  let page, cdp, windowId;
  let view = { w: size.w, h: size.h };
  let crashed = null;
  const url = `${DEMO_URL}?${query}`;
  try {
    browser = await chromium.launch({
      executablePath: CHROME,
      headless: true,
      args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${view.w},${view.h}`],
    });
    const context = await browser.newContext({ viewport: null, colorScheme });
    // A terminal drawn by xterm's WebGL addon records blank in a headless
    // capture; with the addon failing to load, xterm draws into the DOM.
    await context.route(/addon-webgl/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: 'throw new Error("no WebGL terminal in a headless take")' }));
    page = await context.newPage();
    cdp = await context.newCDPSession(page);
    ({ windowId } = await cdp.send("Browser.getWindowForTarget"));
    await sizeWindow(page, cdp, windowId, view.w, view.h);
    const dpr = await page.evaluate(() => devicePixelRatio);
    if (dpr !== SCALE) throw new Error(`the page draws at ${dpr}x, not ${SCALE}x`);
    page.on("pageerror", (e) => log(`demo page error: ${String(e.message || e).split("\n")[0]}`));
    page.on("crash", () => (crashed = "the demo page crashed"));
    await page.goto(url, { waitUntil: "load", timeout: 120000 });
    await page.locator('button[title="Add project"]').first().waitFor({ state: "visible", timeout: 120000 });
  } catch (e) {
    await browser?.close().catch(() => {});
    stopServer(vite);
    throw new Error(`the demo never loaded at ${url}: ${e.message.split("\n")[0]}`);
  }
  log(`demo ${url} at ${view.w}x${view.h} (${colorScheme})`);

  let closing = null;
  const close = () => {
    closing =
      closing ||
      (async () => {
        await browser.close().catch(() => {});
        stopServer(vite);
      })();
    return closing;
  };
  const bounds = () => ({ x: 0, y: 0, w: view.w * SCALE, h: view.h * SCALE, scale: SCALE });
  const control = {
    // A string is a function body, as the app's own control socket takes it.
    async evaluate(fn, ...args) {
      const js = typeof fn === "function" ? `(${fn.toString()})(...${JSON.stringify(args)})` : `(() => { ${fn} })()`;
      return (await page.evaluate(js)) ?? null;
    },
    async call(op, params = {}) {
      if (op === "ping") return true;
      if (op === "quit") return close();
      if (op === "bounds") return bounds();
      if (op === "window") {
        if (params.w != null && params.h != null) {
          view = { w: Math.round(params.w), h: Math.round(params.h) };
          await sizeWindow(page, cdp, windowId, view.w, view.h);
        }
        return bounds();
      }
      throw new Error(`the demo has no "${op}"`);
    },
  };
  const input = {
    move: (x, y) => page.mouse.move(x, y),
    click: (x, y) => page.mouse.click(x, y),
    type: (text) => page.keyboard.type(text),
    press: (key) => page.keyboard.press(key),
    keys: (combo) => page.keyboard.press(combo.split("+").map((k) => KEY_NAMES[k.toLowerCase()] || (k.length === 1 ? k.toUpperCase() : k)).join("+")),
  };
  // The Capture a stage and a take read: the newest frame, a count, stop().
  async function capture(onFrame) {
    const cap = { latest: null, frames: 0 };
    await page.screencast.start({
      size: { width: view.w * SCALE, height: view.h * SCALE },
      quality: 95,
      onFrame: (f) => {
        cap.latest = f.data;
        cap.frames++;
        onFrame(f);
      },
    });
    cap.stop = async () => {
      await page.screencast.stop().catch(() => {});
      if (!cap.frames) throw new Error("the demo's screencast produced no frames");
    };
    return cap;
  }
  return { control, input, page, capture, close, ui: vite ? "demo dev server" : "running demo dev server", proc: { pid: process.pid }, crashed: () => crashed };
}

// recordApp's single-window take, on the demo. `lesson.demo` ({ query,
// colorScheme }) picks the data and the look; `beats.setup` gets
// `{ demo: true, page, lesson }` once the page has loaded, off camera.
async function recordDemoApp({ lines, beats, raw, framesDir, errorShot, lesson, win, Stage = AppStage, pace = {} }) {
  const { gapMs = GAP_MS, leadMs = LEAD_MS, tailMs = TAIL_MS } = pace;
  const size = win || { w: FRAME.width, h: FRAME.height };
  let t0 = Date.now();
  const log = (m) => console.log(`  ${((Date.now() - t0) / 1000).toFixed(2)}s ${m}`);
  const undo = [];
  const later = (fn) => {
    const off = onTeardown(fn);
    undo.push(async () => {
      off();
      await fn();
    });
  };
  const progress = {};
  let stage, capture, rec, app;
  try {
    app = await launchDemo({ size, query: lesson.demo?.query, colorScheme: lesson.demo?.colorScheme, log });
    later(() => app.close());
    if (beats.setup) await beats.setup({ demo: true, page: app.page, lesson });
    rec = new Recorder(raw);
    later(() => rec.stop(Date.now() - t0));
    capture = await app.capture((f) => rec.frame(f));
    later(() => capture.stop());
    const b = await app.control.call("bounds");
    const origin = { x: 0, y: 0, w: b.w / b.scale, h: b.h / b.scale, scale: b.scale };
    stage = await Stage.open(app, capture, { framesDir, log, mouse: "demo", origin, lesson, out: OUT, box: frameBox(OUT, FRAME, ZOOM) });
    later(() => stage.finish());
    await stage.frame("stage");
    await stage.cover();
    await waitForFrames(rec, (n) => app.control.evaluate(blinkTick, n % 2 === 0).catch(() => {})).catch((e) => {
      throw new Error(`${e.message} (the screencast sent ${capture.frames} frames)`);
    });
    await app.control.evaluate(() => document.getElementById("lesson-tick")?.remove()).catch(() => {});
    t0 = rec.startWall;
    stage.t0 = t0;
    const check = () => {
      if (app.crashed()) throw new Error(app.crashed());
      if (rec.failed) throw new Error(`the recording stopped mid-take: ${rec.failed}`);
    };
    await stage.hold(leadMs);
    const timeline = await runBeats(stage, lines, beats, t0, { gapMs, tailMs, progress, check });
    const totalMs = Date.now() - t0;
    await capture.stop();
    await rec.stop(totalMs);
    const extras = stage.timelineExtras ? stage.timelineExtras() : {};
    const warnings = stage.warnings?.length ? { warnings: stage.warnings } : {};
    return { totalMs, lines: timeline, cards: stage.cards, zooms: stage.zooms, box: { w: b.w, h: b.h, scale: b.scale }, app: appStamp(app.ui), source: "demo", ...warnings, ...extras };
  } catch (e) {
    if (capture?.latest) {
      if (errorShot) fs.writeFileSync(errorShot, capture.latest);
      if (framesDir) fs.writeFileSync(path.join(framesDir, "99-error.jpg"), capture.latest);
    }
    e.partial = {
      failedLine: progress.current || null,
      elapsedMs: rec?.started ? Date.now() - t0 : 0,
      lines: progress.lines || [],
      cards: stage?.cards || [],
      zooms: stage?.zooms || [],
      warnings: stage?.warnings || [],
    };
    throw e;
  } finally {
    while (undo.length) {
      try {
        await undo.pop()();
      } catch (err) {
        log(`cleanup: ${err.message}`);
      }
    }
  }
}

module.exports = { launchDemo, recordDemoApp, DEMO_URL, DEMO_PID };
