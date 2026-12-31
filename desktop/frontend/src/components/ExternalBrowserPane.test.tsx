// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn());
const forward = vi.hoisted(() => vi.fn(async () => 4123));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: open, EventsOn: () => () => {} }));
const server = vi.hoisted(() => ({ down: false }));
vi.mock("../../bridge/commands", () => ({
  PeerPortForward: forward,
  LocalServerDown: async () => server.down,
  GetServiceLogs: async () => "",
}));

import { portsLookedAt } from "../portLooks";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { ExternalBrowserPane } from "./ExternalBrowserPane";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  open.mockClear();
  server.down = false;
  useAppStore.setState({ projects: [] });
  render("web");
});

function render(projectName: string) {
  act(() => root.render(<ExternalBrowserPane id="b1" projectName={projectName} projectLabel={projectName} active />));
}

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function submit(value: string) {
  const input = host.querySelector("input")!;
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("ExternalBrowserPane", () => {
  it("opens the address in the system browser", async () => {
    await submit("localhost:3000");
    expect(open).toHaveBeenCalledWith("http://localhost:3000");
    expect(host.textContent).toContain("Opened localhost");
  });

  it("turns free text into a search", async () => {
    await submit("tauri docs");
    expect(open).toHaveBeenCalledWith("https://www.google.com/search?q=tauri%20docs");
  });

  it("opens nothing for an empty address", async () => {
    await submit("   ");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens a paired machine's localhost through a port tunnelled from it", async () => {
    render("peer-aaaaaaaa-web");
    await submit("localhost:3000/admin");
    expect(forward).toHaveBeenCalledWith("aaaaaaaa", 3000);
    expect(open).toHaveBeenCalledWith("http://localhost:4123/admin");
  });

  describe("for a service that is still starting", () => {
    const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
    const look = () => act(async () => portsLookedAt("web", {}));

    beforeEach(() => {
      const services = [{ name: "site", port: 3000, cmd: "", cwd: "" }];
      const project = { name: "web", running: true, services, allServices: services } as unknown as ProjectInfo;
      act(() => useAppStore.setState({ projects: [project] }));
      server.down = true;
    });

    it("waits, and opens the system browser once it answers", async () => {
      await submit("localhost:3000/admin");
      expect(open).not.toHaveBeenCalled();
      expect(host.textContent).toContain("Waiting for site");
      await look();
      expect(open).not.toHaveBeenCalled();
      server.down = false;
      await look();
      expect(open.mock.calls).toEqual([["http://localhost:3000/admin"]]);
      expect(host.textContent).toContain("Opened localhost");
    });

    it("opens nothing after Cancel", async () => {
      await submit("localhost:3000");
      act(() => button("Cancel").click());
      server.down = false;
      await look();
      expect(open).not.toHaveBeenCalled();
      expect(host.textContent).toContain("Search the web");
    });

    it("still opens an address no running service owns", async () => {
      await submit("localhost:3999");
      expect(open).toHaveBeenCalledWith("http://localhost:3999");
    });
  });
});
