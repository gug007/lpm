import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tapEvents } from "../ipc";
import { browserPageCommands } from "./browserPages";
import { portCommands } from "./ports";

vi.mock("./ports", () => ({
  portCommands: {
    list_ports_overview: vi.fn(() => ({
      ports: [
        { port: 3000, project: "shop", service: "web" },
        { port: 5173, project: "", service: "" },
      ],
    })),
  },
}));
vi.mock("./services", () => ({ serviceAnswers: (_p: string, service: string) => service !== "web" }));

const events: string[] = [];
tapEvents((event) => events.push(event));

beforeEach(() => {
  vi.useFakeTimers();
  events.length = 0;
});
afterEach(() => vi.useRealTimers());

describe("a page in the demo's Browser tab", () => {
  it("loads and is done, and stopping it ends that at once", () => {
    browserPageCommands.open_browser({ id: "b1", url: "https://example.com" });
    events.length = 0;
    vi.runAllTimers();
    expect(events).toEqual(["browser-loading", "browser-url-changed", "browser-loading"]);
    browserPageCommands.browser_reload({ id: "b1" });
    browserPageCommands.stop_browser({ id: "b1" });
    events.length = 0;
    vi.runAllTimers();
    expect(events).toEqual([]);
  });

  it("finds no server where nothing listens, or while its service still boots", () => {
    const down = (url: string) => browserPageCommands.local_server_down({ url });
    expect(down("http://localhost:3000/a")).toBe(true);
    expect(down("http://localhost:4999")).toBe(true);
    expect(down("http://localhost:5173")).toBe(false);
    expect(down("https://example.com")).toBe(false);
    expect(portCommands.list_ports_overview).toHaveBeenCalledTimes(3);
  });
});
