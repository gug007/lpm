// A headless host's page: the app's own frontend, run in Node over happy-dom
// instead of the system webview (src-tauri/src/headless/page.rs starts it). It
// is the same program a desktop runs, so a server keeps its tabs, automations
// and phone link by the same code; only what draws is left out.
import { listen, quietStdout, send, type Message } from "./channel";
import { openWindow } from "./dom";
import { answered, installFetch } from "./fetch";
import { keepStorage } from "./storage";
import { installTimers } from "./timers";

interface Init {
  url: string;
  label: string;
  scripts: string[];
  width: number;
  height: number;
  storage?: string;
}

quietStdout();
process.on("uncaughtException", (e) => console.error("page: uncaught", e));
process.on("unhandledRejection", (e) => console.error("page: unhandled rejection", e));

let saveStorage = () => {};
let started = false;

function globalEval(script: string): unknown {
  return (0, eval)(script);
}

function evaluate(script: string, id: unknown): void {
  let value: unknown = null;
  try {
    value = globalEval(script);
  } catch (e) {
    console.error("page: a script from the app failed", e);
  }
  if (typeof id === "number") send({ evaluated: { id, value: JSON.stringify(value ?? null) } });
}

async function start(init: Init): Promise<void> {
  started = true;
  openWindow(init.url, init.width, init.height, () => send({ reload: true }));
  installTimers();
  installFetch(init.url);
  if (init.storage) saveStorage = keepStorage(init.storage);
  await import("../happyDomAnimations");
  const w = window as unknown as Record<string, unknown>;
  w.__LPM_PLATFORM__ = "linux";
  w.ipc = { postMessage: (body: string) => send({ ipc: body }) };
  w.open = () => null;
  document.documentElement.lang = "en";
  document.title = "lpm";
  document.body.innerHTML = '<div id="root"></div>';
  for (const script of init.scripts) {
    try {
      globalEval(script);
    } catch (e) {
      console.error("page: an initialization script failed", e);
    }
  }
  // Nothing here is laid out or drawn, and xterm can't open into a page that
  // isn't. A terminal stays closed and still parses its output into its buffer,
  // which is all a Mac, a phone or an agent's status reads.
  const { Terminal } = await import("@xterm/xterm");
  Terminal.prototype.open = () => {};
  await import("../main");
  send({ loaded: true });
}

function heard(message: Message): void {
  if (message.init && !started) {
    void start(message.init as Init).catch((e) => {
      console.error("page: could not start", e);
      process.exit(1);
    });
  } else if (typeof message.eval === "string") {
    evaluate(message.eval, message.id);
  } else if (message.fetched) {
    answered(message.fetched as Parameters<typeof answered>[0]);
  }
}

function end(): void {
  saveStorage();
  process.exit(0);
}

listen(heard, end);
process.on("SIGTERM", end);
