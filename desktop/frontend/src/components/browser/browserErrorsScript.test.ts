// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import source from "../../../src-tauri/src/browser_errors.js?raw";
import type { PageError } from "./pageErrors";

interface Report {
  page: string;
  errors: Partial<PageError>[];
  more: number;
}

const own = { error: console.error, fetch: window.fetch, setTimeout: window.setTimeout };
const printed = vi.fn();
let tests = 0;
let reports: Report[];
let answer: () => Promise<Response>;
let script: { again: () => void; clear: () => void };

const errors = () => reports.flatMap((report) => report.errors);
const after = (ms: number) => vi.advanceTimersByTime(ms);
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
  vi.useFakeTimers();
  reports = [];
  printed.mockClear();
  console.error = printed;
  window.fetch = () => answer();
  Object.assign(window, {
    webkit: {
      messageHandlers: {
        lpmPageErrors: { postMessage: (body: string) => reports.push(JSON.parse(body).lpmPageErrors) },
      },
    },
  });
  const key = `__lpmErrors_${tests++}`;
  new Function(
    source.replace("__LPM_ERRORS_KEY__", `"${key}"`).replace("__LPM_ERRORS_CHANNEL__", '"lpmPageErrors"'),
  )();
  script = (window as unknown as Record<string, typeof script>)[key];
});

afterEach(() => {
  window.dispatchEvent(new Event("pagehide"));
  vi.useRealTimers();
  console.error = own.error;
  window.fetch = own.fetch;
});

describe("the script in a browser tab's page", () => {
  it("says nothing until something goes wrong", () => {
    after(60_000);
    expect(reports).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports what console.error was given, and still prints it", () => {
    console.error("Failed %s after %d tries", "upload", 3, { id: 7, tags: ["a"] });
    expect(printed).toHaveBeenCalledWith("Failed %s after %d tries", "upload", 3, { id: 7, tags: ["a"] });
    after(0);
    expect(errors()).toMatchObject([
      { kind: "console", message: 'Failed upload after 3 tries {id: 7, tags: ["a"]}', count: 1 },
    ]);
  });

  it("groups repeats, and sends a loop's count rather than its text", () => {
    for (let i = 0; i < 150; i++) console.error("again");
    after(0);
    for (let i = 0; i < 50; i++) console.error("again");
    after(499);
    expect(reports).toHaveLength(1);
    after(1);
    expect(reports).toHaveLength(2);
    expect(reports[0].errors).toMatchObject([{ key: 0, message: "again", count: 150 }]);
    expect(reports[1].errors).toEqual([{ key: 0, count: 200 }]);
    after(60_000);
    expect(reports).toHaveLength(2);
  });

  it("caps how many it keeps, and only counts a flood", () => {
    for (let i = 0; i < 10_000; i++) console.error(`tick ${i}`);
    after(5_000);
    expect(errors()).toHaveLength(50);
    expect(reports.at(-1)!.more).toBe(9_950);
    expect(printed).toHaveBeenCalledTimes(10_000);
  });

  it("counts a loop in full, and lets it hide nothing else", async () => {
    answer = () => Promise.resolve(new Response("", { status: 404 }));
    for (let i = 0; i < 5_000; i++) console.error("loop");
    await window.fetch("http://localhost/api");
    for (let i = 0; i < 5_000; i++) console.error("loop");
    after(1_000);
    expect(reports.at(-1)!.more).toBe(0);
    expect(errors()).toMatchObject([
      { message: "loop", count: 10_000 },
      { kind: "request", message: "404 Not Found", request: "GET http://localhost/api" },
    ]);
  });

  it("keeps every report under the size lpm reads", () => {
    for (let i = 0; i < 50; i++) console.error(`${i} ${"\u0001".repeat(5_000)}`);
    after(60_000);
    expect(errors()).toHaveLength(50);
    expect(Math.max(...reports.map((r) => JSON.stringify({ lpmPageErrors: r }).length))).toBeLessThan(64 * 1024);
  });

  it("reports an uncaught error with its line", () => {
    window.dispatchEvent(
      new ErrorEvent("error", {
        message: "Uncaught TypeError: x is not a function",
        filename: "http://localhost:5173/src/App.tsx?t=1712",
        lineno: 42,
        colno: 13,
      }),
    );
    after(0);
    expect(errors()).toMatchObject([
      { kind: "error", message: "TypeError: x is not a function", file: "http://localhost:5173/src/App.tsx", line: 42, column: 13 },
    ]);
  });

  it("reports a file the page couldn't load", () => {
    const image = document.createElement("img");
    image.src = "http://localhost:5173/logo.png";
    document.body.append(image);
    image.dispatchEvent(new Event("error"));
    image.remove();
    after(0);
    expect(errors()).toMatchObject([
      { kind: "request", message: "Couldn't load <img>", request: "http://localhost:5173/logo.png" },
    ]);
  });

  it("reports a request that was answered with an error, and hands on the answer", async () => {
    answer = () => Promise.resolve(new Response("", { status: 500, statusText: "Internal Server Error" }));
    const response = await window.fetch("http://localhost:5173/api/cart", { method: "post" });
    expect(response.status).toBe(500);
    after(0);
    expect(errors()).toMatchObject([
      { kind: "request", message: "500 Internal Server Error", request: "POST http://localhost:5173/api/cart" },
    ]);
  });

  it("says what a bare number means, and keeps the server's own words", async () => {
    for (const [status, statusText] of [[401, ""], [503, ""], [418, "Short and stout"], [499, ""], [599, ""]] as const) {
      answer = () => Promise.resolve(new Response("", { status, statusText }));
      await window.fetch("http://localhost/api");
    }
    after(0);
    expect(errors().map((error) => error.message)).toEqual([
      "401 Unauthorized",
      "503 Service Unavailable",
      "418 Short and stout",
      "499 Client Error",
      "599 Server Error",
    ]);
  });

  it("tells two addresses that failed the same way apart", async () => {
    answer = () => Promise.resolve(new Response("", { status: 500 }));
    for (const path of ["a", "b", "a"]) await window.fetch(`http://localhost/${path}`);
    after(0);
    const byAddress = Object.groupBy(errors(), (error) => error.request!);
    expect(Object.keys(byAddress)).toEqual(["GET http://localhost/a", "GET http://localhost/b"]);
  });

  it("reports a request that failed once, and still rejects for the page", async () => {
    const reason = new TypeError("Load failed");
    answer = () => Promise.reject(reason);
    await expect(window.fetch("http://localhost:1/")).rejects.toBe(reason);
    const unhandled = Object.assign(new Event("unhandledrejection"), { reason });
    window.dispatchEvent(unhandled);
    after(0);
    expect(errors()).toMatchObject([
      { kind: "request", message: "Failed: TypeError: Load failed", request: "GET http://localhost:1/" },
    ]);
  });

  it("leaves out answers that are fine and requests the page gave up", async () => {
    answer = () => Promise.resolve(new Response("ok"));
    await window.fetch("http://localhost/");
    answer = () => Promise.reject(new DOMException("Aborted", "AbortError"));
    await window.fetch("http://localhost/").catch(() => {});
    await settle();
    after(1_000);
    expect(reports).toEqual([]);
  });

  it("survives an argument that throws or logs an error when read", () => {
    console.error("bad", {
      get nested() {
        console.error("from inside");
        throw new Error("no");
      },
    });
    after(0);
    expect(errors()).toMatchObject([{ message: "bad (unreadable)" }]);
  });

  it("starts over when its list is cleared, and tells it all again when asked", () => {
    console.error("one");
    after(1_000);
    script.clear();
    after(1_000);
    expect(reports).toHaveLength(1);
    console.error("two");
    after(1_000);
    reports = [];
    script.again();
    after(1_000);
    expect(errors()).toMatchObject([{ message: "two", count: 1 }]);
  });

  it("goes quiet when the page is left, and reports again if it comes back", () => {
    console.error("before leaving");
    window.dispatchEvent(new Event("pagehide"));
    after(1_000);
    expect(reports).toEqual([]);
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    after(1_000);
    // The other tests' scripts, still on this page, come back with it.
    expect(errors().filter((error) => error.message === "before leaving")).toHaveLength(1);
  });
});
