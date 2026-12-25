import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ down: vi.fn(async () => true) }));
vi.mock("../bridge/commands", () => ({
  LocalServerDown: h.down,
  PeerPortForward: async (_slug: string, port: number) => port + 50000,
}));
vi.mock("../bridge/runtime", () => ({}));
vi.mock("./notifications/toast", () => ({ toast: {} }));

import { serverDown, serverName, serviceAt, serviceUp } from "./localServer";
import { loopbackPort } from "./loopback";
import { projectAddress } from "./peer/projectPorts";
import { onPortsLookedAt, portsLookedAt } from "./portLooks";
import type { ProjectInfo } from "./types";

const service = (name: string, port = 0, rest = {}) => ({ name, port, cmd: "", cwd: "", ...rest });
const shop = (name = "shop", running: object[] = []) =>
  ({
    name,
    running: running.length > 0,
    services: running,
    allServices: [service("web", 3000), service("api", 3001), service("docs")],
  }) as unknown as ProjectInfo;

beforeEach(() => h.down.mockClear());

describe("an address on this computer", () => {
  it.each([
    ["http://localhost:3000/a", 3000],
    ["http://localhost", 80],
    ["https://127.0.0.1/a", 443],
    ["http://0.0.0.0:8080", 8080],
    ["http://[::1]:3000", 3000],
    ["http://acme.localhost:3000", 3000],
    ["http://192.168.1.20:3000", null],
    ["https://example.com", null],
    ["file:///tmp/index.html", null],
    ["localhost:3000", null],
    ["", null],
  ])("%s is on port %s", (url, port) => expect(loopbackPort(url)).toBe(port));

  it("is the only kind that is checked", async () => {
    expect(await serverDown("shop", "http://192.168.1.20:3000")).toBe(false);
    expect(h.down).not.toHaveBeenCalled();
    expect(await serverDown("shop", "http://localhost:3000")).toBe(true);
    expect(h.down).toHaveBeenLastCalledWith("http://localhost:3000", false);
    await serverDown("peer-0a1b2c3d-shop", "http://localhost:53000");
    expect(h.down).toHaveBeenLastCalledWith("http://localhost:53000", true);
    h.down.mockRejectedValueOnce(new Error("no"));
    expect(await serverDown("shop", "http://localhost:3000")).toBe(false);
  });
});

describe("the service an address belongs to", () => {
  it("is the one the project runs on that port", () => {
    expect(serviceAt(shop(), "http://localhost:3000/cart")).toBe("web");
    expect(serviceAt(shop(), "http://acme.localhost:3001")).toBe("api");
    expect(serviceAt(shop(), "http://localhost:3999")).toBeNull();
    expect(serviceAt(shop(), "http://192.168.1.20:3000")).toBeNull();
    expect(serviceAt(undefined, "http://localhost:3000")).toBeNull();
  });

  it("is the one last seen there when its config names no port", () => {
    portsLookedAt("shop", { docs: [5173], gone: [5174] });
    expect(serviceAt(shop(), "http://localhost:5173")).toBe("docs");
    expect(serviceAt(shop(), "http://localhost:5174")).toBeNull();
    expect(serviceAt(shop("other"), "http://localhost:5173")).toBeNull();
  });

  it("is found behind a connected computer's tunnel, by the port it has there", async () => {
    const url = await projectAddress("peer-0a1b2c3d-shop", "http://localhost:3000/a");
    expect(serviceAt(shop("peer-0a1b2c3d-shop"), url)).toBe("web");
    expect(serverName("peer-0a1b2c3d-shop", url)).toBe("localhost:3000");
    expect(serverName("shop", "http://acme.localhost:3000/a")).toBe("acme.localhost:3000");
    expect(serverName("shop", "http://localhost/a")).toBe("localhost");
  });

  it("is up while it runs, or is about to start again", () => {
    expect(serviceUp(shop("shop", [service("web", 3000)]), "web")).toBe(true);
    expect(serviceUp(shop("shop", [service("web", 3000)]), "api")).toBe(false);
    expect(serviceUp(shop("shop", [service("web", 3000, { exited: true })]), "web")).toBe(false);
    expect(serviceUp(shop("shop", [service("web", 3000, { exited: true, restarting: { at: 1 } })]), "web")).toBe(true);
    expect(serviceUp({ running: false, services: [service("web")] }, "web")).toBe(false);
    expect(serviceUp(undefined, "web")).toBe(false);
  });
});

describe("waiting on the project's port check", () => {
  it("hears each look at that project until it stops listening", () => {
    const heard = vi.fn();
    const stop = onPortsLookedAt("shop", heard);
    portsLookedAt("shop", {});
    portsLookedAt("other", {});
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    portsLookedAt("shop", {});
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
