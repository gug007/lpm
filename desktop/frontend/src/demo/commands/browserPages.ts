import type { ListeningPort } from "../../components/ports/portsModel";
import { loopbackPort } from "../../loopback";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { portCommands } from "./ports";
import { serviceAnswers } from "./services";

// A Browser tab's page is a native view laid over the app, which there is none
// of here. The tab goes through the motions of one over an empty page.
const ANSWERED_MS = 450;
const DONE_MS = 1100;

interface Page {
  visited: string[];
  at: number;
  timers: ReturnType<typeof setTimeout>[];
}

const pages = new Map<string, Page>();

function halt(id: string, page: Page): void {
  page.timers.forEach(clearTimeout);
  page.timers = [];
  emitEvent("browser-loading", { id, phase: "done" });
}

const tellUrl = (id: string, page: Page) => emitEvent("browser-url-changed", { id, url: page.visited[page.at] ?? "" });

function load(id: string, page: Page, arrive: () => void): void {
  halt(id, page);
  const after = (ms: number, run: () => void) => page.timers.push(setTimeout(run, ms));
  emitEvent("browser-loading", { id, phase: "started" });
  after(ANSWERED_MS, () => {
    arrive();
    emitEvent("browser-loading", { id, phase: "answered" });
    tellUrl(id, page);
  });
  after(DONE_MS, () => halt(id, page));
}

function visit({ id, url }: Record<string, unknown>): null {
  const tab = String(id);
  const page = pages.get(tab) ?? { visited: [], at: -1, timers: [] };
  pages.set(tab, page);
  load(tab, page, () => {
    page.visited = [...page.visited.slice(0, page.at + 1), new URL(String(url)).href];
    page.at++;
  });
  return null;
}

const step =
  (by: number) =>
  ({ id }: Record<string, unknown>): null => {
    const page = pages.get(String(id));
    if (page?.visited[page.at + by]) load(String(id), page, () => (page.at += by));
    return null;
  };

function serverDown(url: string): boolean {
  const port = loopbackPort(url);
  if (port === null) return false;
  const { ports } = portCommands.list_ports_overview({}) as { ports: ListeningPort[] };
  const holder = ports.find((p) => p.port === port);
  return !holder || (holder.service !== "" && !serviceAnswers(holder.project, holder.service));
}

export const browserPageCommands: CommandMap = {
  open_browser: visit,
  navigate_browser: visit,
  browser_back: step(-1),
  browser_forward: step(1),
  browser_reload: step(0),
  stop_browser: ({ id }) => {
    const page = pages.get(String(id));
    if (!page) return null;
    halt(String(id), page);
    if (page.at >= 0) tellUrl(String(id), page);
    return null;
  },
  close_browser: ({ id }) => {
    const page = pages.get(String(id));
    page?.timers.forEach(clearTimeout);
    pages.delete(String(id));
    return null;
  },
  // The empty page has nothing to find.
  find_in_browser: () => ({ index: -1, count: 0, capped: false }),
  local_server_down: ({ url }) => serverDown(String(url)),
};
