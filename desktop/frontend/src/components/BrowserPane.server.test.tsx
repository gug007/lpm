// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  listeners: new Map<string, Set<(p: object) => void>>(),
  down: false,
  errors: [] as string[],
}));

vi.mock("../../bridge/commands", () => {
  const record = (name: string) => (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return Promise.resolve();
  };
  const names = [
    "OpenBrowser", "SetBrowserBounds", "SetBrowserTheme", "NavigateBrowser", "BrowserBack", "BrowserForward",
    "BrowserReload", "StopBrowser", "HideBrowser", "CloseBrowser", "KeepBrowsers", "PageErrors", "ClearPageErrors", "CutPages",
  ];
  return {
    ...Object.fromEntries(names.map((n) => [n, record(n)])),
    LocalServerDown: async (...args: unknown[]) => {
      h.calls.push(["LocalServerDown", ...args]);
      return h.down;
    },
    PeerPortForward: async (_slug: string, port: number) => port + 50000,
  };
});
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (p: object) => void) => {
    const all = h.listeners.get(name) ?? new Set();
    h.listeners.set(name, all.add(fn));
    return () => all.delete(fn);
  },
}));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  isLinux: false,
  isWindows: false,
}));
vi.mock("./browser/usePickInBrowser", () => ({ usePickInBrowser: () => ({ picking: false, choices: [], target: null }) }));
vi.mock("../store/settings", () => ({ getSettings: () => ({ browserTheme: "light" }), saveSettings: vi.fn() }));
vi.mock("../theme", () => ({ isDarkTheme: () => false }));
vi.mock("../notifications/toast", () => ({ toast: { error: (message: string) => h.errors.push(message) } }));

import { browserStartUrl } from "../browserStartUrls";
import { portsLookedAt } from "../portLooks";
import { useAppStore } from "../store/app";
import { useBrowserUrls } from "../store/browserUrls";
import type { ProjectInfo } from "../types";
import { BrowserPane } from "./BrowserPane";

const PEER = "peer-0a1b2c3d-shop";
let container: HTMLDivElement;
let root: Root;
let project = "shop";
const toggleService = vi.fn(async (_project: string, service: string) => run(service));

const called = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);
const emit = (name: string, p: object) => act(() => h.listeners.get(name)?.forEach((fn) => fn({ id: "browser-1", ...p })));
const at = (url: string) => emit("browser-url-changed", { url });
const input = () => container.querySelector("input")!;
const text = () => container.textContent ?? "";
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label || b.textContent === label);
const press = (label: string) => act(async () => button(label)!.click());
const look = () => act(async () => portsLookedAt(project, {}));

// The project with these of its services running.
function run(...names: string[]) {
  const service = (name: string, port: number) => ({ name, port, cmd: "", cwd: "" });
  const all = [service("web", 3000), service("api", 3001)];
  const services = all.filter((s) => names.includes(s.name));
  const info = { name: project, running: services.length > 0, services, allServices: all } as unknown as ProjectInfo;
  act(() => useAppStore.setState({ projects: [info] }));
}

async function draw(name = "shop") {
  project = name;
  await act(async () =>
    root.render(
      <BrowserPane id="browser-1" projectName={name} projectLabel="Shop" active services={[{ name: "web", port: 3000 }]} />,
    ),
  );
}

async function go(address: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), address);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => container.querySelector("form")!.requestSubmit());
}

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  Object.assign(h, { calls: [], down: false, errors: [] });
  toggleService.mockClear();
  useAppStore.setState({ toggleService });
  await draw();
  run("web");
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await new Promise((r) => setTimeout(r, 30));
});

describe("opening a service that is still starting", () => {
  beforeEach(() => {
    h.down = true;
  });

  it("waits for it, and opens the page at the first look that finds it up", async () => {
    await go("localhost:3000/billing");
    expect(text()).toContain("Waiting for web");
    expect(text()).toContain("localhost:3000 isn't answering yet. The page opens here as soon as it does.");
    expect(h.errors).toEqual([]);
    expect(browserStartUrl("browser-1")).toBe("http://localhost:3000/billing");

    await look();
    expect(called("OpenBrowser")).toEqual([]);
    h.down = false;
    await look();
    expect(called("OpenBrowser").map(([, url]) => url)).toEqual(["http://localhost:3000/billing"]);
    expect(text()).not.toContain("Waiting for web");
    expect(browserStartUrl("browser-1")).toBeUndefined();
    await look();
    expect(called("OpenBrowser")).toHaveLength(1);
  });

  it("goes back to the start page on Cancel, and opens nothing later", async () => {
    await go("localhost:3000");
    await press("Cancel");
    expect(text()).toContain("Open a running service");
    expect(input().value).toBe("");
    h.down = false;
    await look();
    expect(called("OpenBrowser")).toEqual([]);
  });

  it("has the area to itself over a page that was open, which Cancel brings back", async () => {
    h.down = false;
    await go("localhost:3001/docs");
    at("http://localhost:3001/docs");
    h.down = true;
    h.calls = [];
    await go("localhost:3000");
    expect(text()).toContain("Waiting for web");
    expect(called("HideBrowser")).toEqual([["browser-1"]]);
    await press("Cancel");
    expect(input().value).toBe("http://localhost:3001/docs");
    expect(called("NavigateBrowser")).toEqual([]);
  });

  it("offers to start it again when it stops before it answers", async () => {
    await go("localhost:3000");
    run();
    expect(text()).toContain("web isn't running");
    await press("Start web");
    expect(toggleService).toHaveBeenCalledWith("shop", "web");
    expect(text()).toContain("Waiting for web");
    h.down = false;
    await look();
    expect(called("OpenBrowser")).toHaveLength(1);
  });

  it("gives way to the next address", async () => {
    await go("localhost:3000");
    await go("https://example.com");
    expect(called("OpenBrowser").map(([, url]) => url)).toEqual(["https://example.com"]);
    h.down = false;
    await look();
    expect(called("NavigateBrowser")).toEqual([]);
  });

  it.each([
    ["no service owns", "localhost:3999", "localhost:3999"],
    ["a stopped service owns", "localhost:3001", "localhost:3001"],
  ])("still says so for an address %s", async (_what, address, server) => {
    await go(address);
    expect(h.errors).toEqual([`Nothing is running at ${server}`]);
    expect(text()).toContain("Open a running service");
  });

  it("waits on a connected computer's service through its tunnel", async () => {
    await draw(PEER);
    run("web");
    await go("localhost:3000/a");
    expect(text()).toContain("localhost:3000 isn't answering yet.");
    expect(called("LocalServerDown").at(-1)).toEqual(["http://localhost:53000/a", true]);
    h.down = false;
    await look();
    expect(called("OpenBrowser").map(([, url]) => url)).toEqual(["http://localhost:53000/a"]);
  });
});

describe("Reload", () => {
  const line = "Nothing is running at localhost:3000. You're still seeing the page from before.";

  async function openPage(url = "http://localhost:3000/billing") {
    await go(url);
    at(url);
    h.calls = [];
  }

  it("reloads a page whose server answers", async () => {
    await openPage();
    await press("Reload");
    expect(called("BrowserReload")).toEqual([["browser-1"]]);
    expect(text()).not.toContain("Nothing is running");
  });

  it("asks about no server of another computer", async () => {
    await openPage("https://example.com/");
    h.down = true;
    await press("Reload");
    expect(called("LocalServerDown")).toEqual([]);
    expect(called("BrowserReload")).toHaveLength(1);
  });

  it("says when the server is gone, and Start brings both back", async () => {
    await openPage();
    run();
    h.down = true;
    await press("Reload");
    expect(text()).toContain(line);
    expect(called("BrowserReload")).toEqual([]);

    await press("Start web");
    expect(toggleService).toHaveBeenCalledWith("shop", "web");
    expect(text()).toContain("Waiting for web at localhost:3000. You're still seeing the page from before.");
    h.down = false;
    await look();
    expect(called("BrowserReload")).toEqual([["browser-1"]]);
    expect(text()).not.toContain("You're still seeing");
  });

  it("never offers to start one that runs, which would stop it", async () => {
    await openPage();
    h.down = true;
    await press("Reload");
    expect(button("Start web")).toBeUndefined();
    await press("Cancel");
    expect(text()).not.toContain("You're still seeing");
  });

  it("offers no start for a server that is none of the project's", async () => {
    await openPage("http://localhost:3999/");
    h.down = true;
    await press("Reload");
    expect(text()).toContain("Nothing is running at localhost:3999.");
    expect(container.textContent).not.toContain("Start ");
    at("https://example.com/");
    expect(text()).not.toContain("Nothing is running");
  });

  it("names a connected computer's server by its own port, and doesn't hold its page up", async () => {
    await draw(PEER);
    run();
    await go("localhost:3000/a");
    at("http://localhost:53000/a");
    h.calls = [];
    h.down = true;
    await press("Reload");
    expect(h.calls.map(([name]) => name).filter((n) => n === "BrowserReload" || n === "LocalServerDown")).toEqual([
      "BrowserReload",
      "LocalServerDown",
    ]);
    expect(text()).toContain(line);
    await press("Start web");
    expect(toggleService).toHaveBeenCalledWith(PEER, "web");
  });
});

describe("a page that loads", () => {
  const phase = async (name: string) => {
    emit("browser-loading", { phase: name });
    await act(() => new Promise<void>((r) => setTimeout(r, 140)));
  };
  const bar = () => container.querySelector('[role="progressbar"]');

  beforeEach(async () => {
    await go("https://example.com");
    h.calls = [];
  });

  it("turns Reload into Stop and moves its line once, until it's done", async () => {
    await phase("started");
    const before = bar()!.className;
    expect(button("Reload")).toBeUndefined();
    await phase("answered");
    expect(bar()!.className).not.toBe(before);
    await phase("done");
    expect(bar()).toBeNull();
    expect(button("Stop loading")).toBeUndefined();
  });

  it("shows nothing for one that is quicker than the eye", async () => {
    emit("browser-loading", { phase: "started" });
    expect(bar()).toBeNull();
    await phase("done");
    expect(bar()).toBeNull();
    expect(button("Reload")).toBeDefined();
  });

  it("ends at once on Stop, whatever the page does", async () => {
    await phase("started");
    await press("Stop loading");
    expect(called("StopBrowser")).toEqual([["browser-1"]]);
    expect(called("BrowserReload")).toEqual([]);
    expect(bar()).toBeNull();
    expect(button("Reload")).toBeDefined();
  });

  it("is another tab's own", async () => {
    await act(async () => h.listeners.get("browser-loading")?.forEach((fn) => fn({ id: "browser-2", phase: "started" })));
    await act(() => new Promise<void>((r) => setTimeout(r, 140)));
    expect(bar()).toBeNull();
    expect(useBrowserUrls.getState().urls["browser-1"]).toBe("https://example.com");
  });
});
