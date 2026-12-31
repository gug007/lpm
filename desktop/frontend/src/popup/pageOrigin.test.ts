// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { framedReport } from "./pageOrigin";
import { appDocument } from "./popupDocument";
import type { PopupPayload } from "./popupTypes";

const payload = {
  data: null,
  text: "",
  error: "",
  theme: { mode: "dark", colors: {} },
  project: "shop",
  action: "sales",
  view: "tab",
} as unknown as PopupPayload;

const HTML = [
  "<!doctype html>",
  "<html><head><title>Sales</title></head>",
  "<body><script>",
  "function draw(d) { d.plans.map(String); }",
  "draw({});",
  "</script></body></html>",
].join("\n");

const page = (framed: boolean, base?: string) =>
  appDocument(HTML, payload, { base, name: "sales.html", framed });

// Where `text` is in the document, as an engine tells it.
function spot(doc: string, text: string) {
  const before = doc.slice(0, doc.lastIndexOf(text));
  return { line: before.split("\n").length, column: before.length - before.lastIndexOf("\n") };
}

describe("where a mini app's lines are in its document", () => {
  it("counts what lpm put ahead of them", () => {
    for (const framed of [true, false]) {
      const { doc, origin } = page(framed);
      const at = spot(doc, "d.plans");
      expect(at.line - origin.added).toBe(4);
      expect(at.column).toBe(20);
      const title = spot(doc, "<title>");
      expect(title.line).toBe(origin.at + origin.added);
      expect(title.column - origin.shift).toBe(13);
    }
  });

  it("knows the folder a page's files are in", () => {
    expect(page(false, "http://127.0.0.1:5000/tok/sales.html").origin.base).toBe("http://127.0.0.1:5000/tok/");
    expect(page(false).origin.base).toBe("");
  });
});

describe("the errors a framed page reports", () => {
  const own = { error: console.error, fetch: window.fetch, setTimeout: window.setTimeout };
  const posted = vi.fn();
  let runs = 0;
  const reported = () => posted.mock.calls.flatMap(([message]) => JSON.parse(framedReport(message)!).errors);

  const run = (base?: string) => {
    const { doc } = page(true, base);
    const first = new DOMParser().parseFromString(doc, "text/html").scripts[0];
    const script = first.textContent.replace('"__lpmErrors"', `"__lpmErrors_${runs++}"`);
    // The page's own window here has no frame around it to tell.
    new Function("window", script)(
      new Proxy(window, {
        get: (target, key) => {
          if (key === "parent") return { postMessage: posted };
          const value = Reflect.get(target, key);
          return typeof value === "function" && !/^[A-Z]/.test(String(key)) ? value.bind(target) : value;
        },
      }),
    );
    return doc;
  };
  const thrown = (message: string, stack: string) => Object.assign(new Error(message), { stack });

  beforeEach(() => {
    vi.useFakeTimers();
    posted.mockClear();
    console.error = () => {};
  });

  afterEach(() => {
    window.dispatchEvent(new Event("pagehide"));
    vi.useRealTimers();
    console.error = own.error;
    window.fetch = own.fetch;
  });

  it("names the page and its own line, in the place and the stack", () => {
    const doc = run();
    const { line, column } = spot(doc, "d.plans");
    const here = location.href;
    const error = thrown("no plans", `draw@${here}:${line}:${column}\nglobal code@${here}:${line + 1}:1`);
    window.dispatchEvent(
      new ErrorEvent("error", { message: "Error: no plans", filename: here, lineno: line, colno: column, error }),
    );
    vi.advanceTimersByTime(0);
    expect(reported()).toMatchObject([
      {
        kind: "error",
        message: "Error: no plans",
        file: "sales.html",
        line: 4,
        column: 20,
        stack: "draw@sales.html:4:20\nglobal code@sales.html:5:1",
      },
    ]);
  });

  it("finds a rejection's place, passing over lpm's own lines", () => {
    const doc = run();
    const { line, column } = spot(doc, "d.plans");
    const reason = thrown("no plans", `Error: no plans\n    at lpm (${location.href}:3:1)\n    at draw (${location.href}:${line}:${column})`);
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));
    vi.advanceTimersByTime(0);
    expect(reported()).toMatchObject([{ kind: "rejection", file: "sales.html", line: 4, stack: "at draw (sales.html:4:20)" }]);
  });

  it("calls the page's files by their path, not the address they're served at", () => {
    const base = "http://127.0.0.1:5000/tok/";
    run(`${base}sales.html`);
    console.error(thrown("late", `load@${base}js/app.js:7:3`));
    vi.advanceTimersByTime(0);
    expect(reported()).toMatchObject([{ kind: "console", file: "js/app.js", line: 7, stack: "load@js/app.js:7:3" }]);
  });

  it("says so when the engine keeps an error to itself", () => {
    run();
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    vi.advanceTimersByTime(0);
    expect(reported()[0].message).toBe("An error in a script file the page loads. The page isn't told which.");
  });
});

describe("framedReport", () => {
  it("takes nothing else a page posts", () => {
    expect(framedReport({ lpmPageErrors: "{}" })).toBe("{}");
    for (const other of [{ lpmPageErrors: { errors: [] } }, { lpmRefresh: true }, "x", null]) {
      expect(framedReport(other)).toBeNull();
    }
  });
});
