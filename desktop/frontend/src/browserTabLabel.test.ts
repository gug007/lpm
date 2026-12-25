// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));
vi.mock("../bridge/runtime", () => ({}));
vi.mock("./notifications/toast", () => ({ toast: {} }));
vi.mock("./store/browserRequest", () => ({ requestProjectBrowser: vi.fn() }));

import { browserTabLabel, nameBrowserTabs, type TabLabelSource } from "./browserTabLabel";
import { applyManualTerminalRename, collectTerminals, makeBrowser, makePaneLeaf, makeTerminal, type PaneNode } from "./paneTree";

const here: TabLabelSource = {
  services: [{ name: "web", port: 3000 }, { name: "api", port: 3001 }],
  portBehind: (port) => port,
};
const named = (url: string, current = "Browser", source = here) => browserTabLabel(url, current, source);

describe("browserTabLabel", () => {
  it("names a service's page as a port link does", () => {
    expect(named("http://localhost:3000/pricing?x=1")).toBe("web :3000");
    expect(named("http://127.0.0.1:3001/")).toBe("api :3001");
    expect(named("http://[::1]:3001/")).toBe("api :3001");
    expect(named("http://localhost:4200/")).toBe("localhost:4200");
  });

  it("names any other page after its site", () => {
    expect(named("https://www.github.com/gug007")).toBe("github.com");
    expect(named("http://192.168.1.20:8080/", "web :3000")).toBe("192.168.1.20:8080");
    expect(named("http://shop.localhost:3000/")).toBe("shop.localhost:3000");
  });

  it("keeps the name it has when the page says nothing", () => {
    for (const url of ["", "about:blank", "data:text/html,hi"]) expect(named(url, "web :3000")).toBe("web :3000");
  });

  it("keeps a service's name once that service has stopped", () => {
    const stopped = { ...here, services: [] };
    expect(named("http://localhost:3000/", "web :3000", stopped)).toBe("web :3000");
    expect(named("http://localhost:3001/", "web :3000", stopped)).toBe("localhost:3001");
  });

  it("goes by the port on the project's own computer, reached through a tunnel", () => {
    const peer = { ...here, portBehind: (port: number) => (port === 51000 ? 3000 : null) };
    expect(named("http://localhost:51000/", "Browser", peer)).toBe("web :3000");
    expect(named("http://localhost:52000/", "api :3001", peer)).toBe("api :3001");
  });
});

describe("nameBrowserTabs", () => {
  const tree: PaneNode = {
    kind: "split",
    direction: "row",
    ratio: 0.5,
    a: makePaneLeaf("p1", [makeTerminal("t1", "Claude"), makeBrowser("b1")]),
    b: makePaneLeaf("p2", [applyManualTerminalRename(makeBrowser("b2"), "Checkout"), makeBrowser("b3")]),
  };
  const labels = (node: PaneNode) => collectTerminals(node).map((t) => t.label);

  it("follows each page, and leaves a typed name and an unopened tab alone", () => {
    const urls = { t1: "http://localhost:3000/", b1: "http://localhost:3000/", b2: "https://github.com/" };
    const next = nameBrowserTabs(tree, urls, here);
    expect(labels(next)).toEqual(["Claude", "web :3000", "Checkout", "Browser"]);
    expect(nameBrowserTabs(next, urls, here)).toBe(next);
    expect(labels(nameBrowserTabs(next, { ...urls, b1: "https://github.com/" }, here))).toEqual([
      "Claude", "github.com", "Checkout", "Browser",
    ]);
  });
});
