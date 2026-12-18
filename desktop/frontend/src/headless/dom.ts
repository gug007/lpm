import { Window } from "happy-dom";

// The page's browser: happy-dom's document, put where the app looks for a
// browser's globals. It lays nothing out and draws nothing.

// What Node already has and the app uses as it would a browser's.
const NODE_OWN = new Set([
  "AbortController",
  "AbortSignal",
  "Blob",
  "Buffer",
  "BroadcastChannel",
  "Headers",
  "MessageChannel",
  "Request",
  "Response",
  "TextDecoder",
  "TextEncoder",
  "URL",
  "URLSearchParams",
  "WebSocket",
  "atob",
  "btoa",
  "clearImmediate",
  "clearInterval",
  "clearTimeout",
  "console",
  "crypto",
  "fetch",
  "performance",
  "process",
  "queueMicrotask",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "setImmediate",
  "setInterval",
  "setTimeout",
  "structuredClone",
]);

// A browser's, though Node has its own by these names.
const DOM_OWN = new Set([
  "CustomEvent",
  "Event",
  "EventTarget",
  "document",
  "localStorage",
  "location",
  "navigator",
  "sessionStorage",
]);

export function openWindow(url: string, width: number, height: number, onReload: () => void): Window {
  const win = new Window({
    url,
    width,
    height,
    settings: {
      disableJavaScriptFileLoading: true,
      disableJavaScriptEvaluation: false,
      disableCSSFileLoading: true,
      disableIframePageLoading: true,
      disableComputedStyleRendering: true,
      navigator: {
        userAgent: `Mozilla/5.0 (X11; Linux ${process.arch === "arm64" ? "aarch64" : "x86_64"}) AppleWebKit/605.1.15 (KHTML, like Gecko) lpm-headless`,
      },
    },
  });
  const nodeHas = new Set(Object.getOwnPropertyNames(globalThis));
  const seen = new Set<string>();
  for (let proto: object | null = win; proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (seen.has(key) || key === "constructor" || NODE_OWN.has(key)) continue;
      seen.add(key);
      if (nodeHas.has(key) && !DOM_OWN.has(key)) continue;
      const method = !/^[A-Z]/.test(key);
      let unbound: unknown;
      let bound: unknown;
      const read = () => {
        const value = (win as unknown as Record<string, unknown>)[key];
        if (!method || typeof value !== "function") return value;
        if (value !== unbound) {
          unbound = value;
          bound = value.bind(win);
        }
        return bound;
      };
      try {
        Object.defineProperty(globalThis, key, {
          configurable: true,
          enumerable: true,
          get: read,
          set: (value) => {
            (win as unknown as Record<string, unknown>)[key] = value;
          },
        });
      } catch {}
    }
  }
  for (const key of ["window", "self", "top", "parent", "frames"]) {
    Object.defineProperty(globalThis, key, { configurable: true, value: globalThis });
  }
  try {
    Object.defineProperty(win.location, "reload", { configurable: true, value: onReload });
  } catch {}
  return win;
}
