import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowserDownload } from "./browserDownloads";

const h = vi.hoisted(() => ({
  tell: (_: unknown) => {},
  reveal: vi.fn(async (_path: string) => {}),
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("../bridge/commands", () => ({ RevealInFinder: h.reveal }));
vi.mock("../bridge/runtime", () => ({
  EventsOn: (_name: string, fn: (p: unknown) => void) => {
    h.tell = fn;
    return () => {};
  },
}));
vi.mock("./notifications/toast", () => ({ toast: h.toast }));
vi.mock("./machineWords", () => ({ revealLabel: () => "Reveal in Finder" }));

import { watchBrowserDownloads } from "./browserDownloads";

const tell = (phase: BrowserDownload["phase"], over: Partial<BrowserDownload> = {}) =>
  h.tell({ key: 1, name: "orders (1).csv", path: "/Users/ada/Downloads/orders (1).csv", phase, reason: "", ...over });

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  stop = watchBrowserDownloads();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("a file a page downloads", () => {
  it("is named once it's done, and shown where it is", () => {
    tell("started");
    tell("done");
    vi.runAllTimers();
    expect(h.toast.loading).not.toHaveBeenCalled();
    const [title, options] = h.toast.success.mock.calls[0];
    expect(title).toBe("Downloaded orders (1).csv");
    expect(options.action.label).toBe("Reveal in Finder");
    options.action.onClick();
    expect(h.reveal).toHaveBeenCalledWith("/Users/ada/Downloads/orders (1).csv");
  });

  it("is named while it takes long, in the message that tells of its end", () => {
    tell("started");
    vi.advanceTimersByTime(1000);
    expect(h.toast.loading).toHaveBeenCalledWith("Downloading orders (1).csv", { id: "browser-download:1" });
    tell("done");
    expect(h.toast.success.mock.calls[0][1].id).toBe("browser-download:1");
  });

  it("says why it failed, or only that it did", () => {
    tell("failed", { reason: "The network connection was lost." });
    tell("failed", { key: 2 });
    expect(h.toast.error.mock.calls.map(([title, o]) => [title, o.description])).toEqual([
      ["Couldn't download orders (1).csv", "The network connection was lost."],
      ["Couldn't download orders (1).csv", "It stopped before it was done."],
    ]);
  });

  it("goes without a word when it was called off", () => {
    tell("started");
    tell("dropped");
    vi.runAllTimers();
    expect(h.toast.loading).not.toHaveBeenCalled();
    expect(h.toast.dismiss).toHaveBeenCalledWith("browser-download:1");
  });
});
