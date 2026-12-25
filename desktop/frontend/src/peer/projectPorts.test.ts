import { describe, expect, it, vi } from "vitest";

const forward = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => ({ PeerPortForward: forward }));
vi.mock("../../bridge/runtime", () => ({}));
vi.mock("../notifications/toast", () => ({ toast: {} }));

import { projectAddress, projectPortBehind } from "./projectPorts";

const PEER = "peer-0a1b2c3d-shop";

describe("the address of a project's server", () => {
  it("is as typed on this computer", async () => {
    expect(await projectAddress("shop", "http://acme.localhost:3000/a")).toBe("http://acme.localhost:3000/a");
    expect(forward).not.toHaveBeenCalled();
  });

  it("goes through the tunnel of a connected one, under the same name", async () => {
    forward.mockImplementation(async (_slug: string, port: number) => port + 50000);
    expect(await projectAddress(PEER, "http://localhost:3000/a?b=1")).toBe("http://localhost:53000/a?b=1");
    expect(await projectAddress(PEER, "http://[::1]:3001")).toBe("http://localhost:53001");
    expect(await projectAddress(PEER, "http://acme.localhost:3000/a")).toBe("http://acme.localhost:53000/a");
    expect(await projectAddress(PEER, "http://192.168.1.20:3000")).toBe("http://192.168.1.20:3000");
    expect(await projectAddress(PEER, "https://acme.localhost.dev:3000")).toBe("https://acme.localhost.dev:3000");
  });

  it("stays when it is the tunnel's own, as a page's address is", async () => {
    forward.mockImplementation(async (_slug: string, port: number) => port + 50000);
    await projectAddress(PEER, "http://localhost:3000");
    forward.mockClear();
    expect(await projectAddress(PEER, "http://localhost:53000/cart")).toBe("http://localhost:53000/cart");
    expect(forward).not.toHaveBeenCalled();
    expect(projectPortBehind(PEER, 53000)).toBe(3000);
  });
});
