// Runs in a browser tab's page before the page's own scripts (browser_errors.rs)
// and reports its errors and failed requests to lpm as they happen. lpm takes
// nothing but that list from it, and cuts it down again on its own side.
(() => {
  const KEY = __LPM_ERRORS_KEY__;
  const CHANNEL = __LPM_ERRORS_CHANNEL__;
  if (window[KEY]) return;
  const MAX_ERRORS = 50;
  const MAX_TEXT = 1000;
  const MAX_STACK_LINES = 12;
  const MAX_REPORT = 48 * 1024;
  const SEND_EVERY = 500;
  // Past this many of one kind between two reports, the rest are only counted:
  // a page logging in a loop pays little for it, and hides nothing else.
  const MAX_READ = 200;

  const W = window;
  const { stringify } = JSON;
  const wait = W.setTimeout.bind(W);
  const clock = performance.now.bind(performance);
  const { apply } = Reflect;

  const page = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let groups = new Map();
  let unsent = new Set();
  let nextKey = 0;
  let more = 0;
  let read = {};
  let latest = {};
  let due = false;
  let sentAt = -SEND_EVERY;
  let busy = false;
  let left = false;
  const told = new WeakSet();

  const clip = (value, max) => {
    const s = String(value == null ? "" : value);
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  };

  const post = (report) => {
    const native = W.webkit?.messageHandlers?.[CHANNEL];
    if (native) native.postMessage(stringify({ [CHANNEL]: report }));
    // An object, as Tauri's own listener there reads only strings.
    else if (W.chrome?.webview) W.chrome.webview.postMessage({ [CHANNEL]: report });
  };

  const send = () => {
    due = false;
    if (left) return;
    sentAt = clock();
    read = {};
    const errors = [];
    let size = 0;
    for (const group of unsent) {
      const { sent, id, ...whole } = group;
      const error = sent ? { key: group.key, count: group.count } : whole;
      const length = stringify(error).length;
      if (errors.length > 0 && size + length > MAX_REPORT) break;
      size += length;
      errors.push(error);
      group.sent = true;
      unsent.delete(group);
    }
    try {
      post({ page, errors, more });
    } catch {}
    if (unsent.size > 0) schedule();
  };

  const schedule = () => {
    if (due) return;
    due = true;
    wait(send, Math.max(0, sentAt + SEND_EVERY - clock()));
  };

  // Our own lines and the engine's are no use to anyone reading the stack.
  const frames = (error) => {
    let stack = "";
    try {
      stack = error?.stack;
    } catch {}
    if (typeof stack !== "string") return [];
    return clip(stack, 20000)
      .split("\n")
      .filter((line) => /:\d+:\d+\)?$/.test(line.trim()) && !/user-script:|<anonymous>:\d+:\d+/.test(line))
      .slice(0, MAX_STACK_LINES)
      .map((line) => clip(line.trim(), 300));
  };

  const place = (file, line, column) => ({
    file: clip(file, 500).replace(/[?#].*$/, ""),
    line: line > 0 ? line : null,
    column: column > 0 ? column : null,
  });

  // Where the page's own code was, rather than a library it called.
  const placeIn = (lines) => {
    let first = null;
    for (const line of lines) {
      const at = /((?:https?|file|blob|webpack-internal):.+?):(\d+):(\d+)\)?$/.exec(line);
      if (!at) continue;
      const found = place(at[1], Number(at[2]), Number(at[3]));
      if (!/node_modules|\/\.vite\/deps\/|react-dom|jsx-dev-runtime/.test(found.file)) return found;
      first ??= found;
    }
    return first ?? place("", 0, 0);
  };

  const isError = (value) =>
    value instanceof Error || (typeof DOMException === "function" && value instanceof DOMException);

  const preview = (value, depth) => {
    if (typeof value === "string") return stringify(clip(value, 200));
    if (typeof value === "function") return "function";
    if (value === null || typeof value !== "object") return String(value);
    if (isError(value)) return `${value.name}: ${clip(value.message, MAX_TEXT)}`;
    if (value.nodeType === 1) return `<${String(value.localName)}>`;
    const list = Array.isArray(value);
    if (depth === 0) return list ? "[…]" : "{…}";
    const keys = list ? null : Object.keys(value);
    const shown = list
      ? value.slice(0, 10).map((item) => preview(item, depth - 1))
      : keys.slice(0, 10).map((key) => `${clip(key, 60)}: ${preview(value[key], depth - 1)}`);
    if ((list ? value.length : keys.length) > 10) shown.push("…");
    return list ? `[${shown.join(", ")}]` : `{${shown.join(", ")}}`;
  };

  const text = (value) => {
    try {
      return typeof value === "string" ? clip(value, MAX_TEXT) : preview(value, 2);
    } catch {
      return "(unreadable)";
    }
  };

  // What console.error prints for its arguments, %s and the like filled in.
  const logged = (args) => {
    const rest = args.slice(0, 10);
    if (typeof rest[0] !== "string") return rest.map(text).join(" ");
    const head = clip(rest.shift(), MAX_TEXT).replace(/%[sdifoOc%]/g, (mark) => {
      if (mark === "%%") return "%";
      if (rest.length === 0) return mark;
      const value = rest.shift();
      return mark === "%c" ? "" : text(value);
    });
    return [head, ...rest.map(text)].join(" ");
  };

  const repeated = (group) => {
    group.count += 1;
    unsent.add(group);
    schedule();
  };

  // `request` is what a failed one asked for, apart from what went wrong.
  const note = (kind, message, at, stack, request = "") => {
    const said = clip(message, MAX_TEXT);
    const id = `${kind}\n${said}\n${request}\n${at.file}:${at.line}:${at.column}`;
    const known = groups.get(id);
    if (known) {
      repeated(known);
      return known;
    }
    if (groups.size >= MAX_ERRORS) {
      more += 1;
      schedule();
      return null;
    }
    const group = { id, key: nextKey++, kind, message: said, request, ...at, stack: stack.join("\n"), count: 0, sent: false };
    groups.set(id, group);
    repeated(group);
    return group;
  };

  // Reading an error can run the page's own getters, which may log one too.
  // `says` is what tells a repeat without reading it.
  const watch = (kind, take, says) => {
    if (busy) return;
    read[kind] = (read[kind] ?? 0) + 1;
    if (read[kind] > MAX_READ) {
      const last = latest[kind];
      if (last?.group && typeof says === "string" && last.says === says) {
        repeated(last.group);
      } else {
        more += 1;
        schedule();
      }
      return;
    }
    busy = true;
    try {
      latest[kind] = { says, group: take() };
    } catch {
    } finally {
      busy = false;
    }
  };

  const wrap = (owner, name, run) => {
    const own = owner?.[name];
    if (typeof own !== "function") return;
    // A proxy still reads as the engine's own function to a page that checks.
    owner[name] = new Proxy(own, {
      apply: (target, self, args) => run(() => apply(target, self, args), self, args),
    });
  };

  W.addEventListener(
    "error",
    (event) => {
      const from = event.target;
      if (from && from !== W && from.nodeType === 1) {
        watch("request", () => {
          const url = from.currentSrc || from.src || from.href;
          if (typeof url !== "string" || !url) return null;
          return note("request", `Couldn't load <${from.localName}>`, place("", 0, 0), [], clip(url, 500));
        });
        return;
      }
      if (!(event instanceof ErrorEvent)) return;
      const take = () => {
        const message = event.message.replace(/^Uncaught /, "") || text(event.error);
        if (/^ResizeObserver loop/.test(message)) return null;
        const lines = frames(event.error);
        const at = event.filename ? place(event.filename, event.lineno, event.colno) : placeIn(lines);
        return note("error", message, at, lines);
      };
      watch("error", take, event.message);
    },
    true,
  );

  W.addEventListener("unhandledrejection", (event) =>
    watch("rejection", () => {
      const { reason } = event;
      if (reason && typeof reason === "object" && told.has(reason)) return null;
      const lines = frames(reason);
      return note("rejection", text(reason), placeIn(lines), lines);
    }),
  );

  wrap(W.console, "error", (call, _self, args) => {
    const take = () => {
      const thrown = args.find(isError);
      const lines = thrown ? frames(thrown) : frames(new Error());
      return note("console", logged(args), placeIn(lines), lines);
    };
    watch("console", take, args[0]);
    return call();
  });

  const failedRequest = (method, url, what, made) => {
    const lines = frames(made);
    return note("request", what, placeIn(lines), lines, `${clip(method, 20)} ${clip(url, 500)}`);
  };
  // HTTP/2 and later answer with the number alone.
  const STATUS = {
    400: "Bad Request",
    401: "Unauthorized",
    402: "Payment Required",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    406: "Not Acceptable",
    407: "Proxy Authentication Required",
    408: "Request Timeout",
    409: "Conflict",
    410: "Gone",
    411: "Length Required",
    412: "Precondition Failed",
    413: "Content Too Large",
    414: "URI Too Long",
    415: "Unsupported Media Type",
    416: "Range Not Satisfiable",
    417: "Expectation Failed",
    418: "I'm a teapot",
    421: "Misdirected Request",
    422: "Unprocessable Content",
    423: "Locked",
    424: "Failed Dependency",
    425: "Too Early",
    426: "Upgrade Required",
    428: "Precondition Required",
    429: "Too Many Requests",
    431: "Request Header Fields Too Large",
    451: "Unavailable For Legal Reasons",
    500: "Internal Server Error",
    501: "Not Implemented",
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
    505: "HTTP Version Not Supported",
    507: "Insufficient Storage",
    508: "Loop Detected",
    511: "Network Authentication Required",
  };
  const answered = (status, words) =>
    `${status} ${clip(String(words || "").trim(), 100) || STATUS[status] || (status < 500 ? "Client Error" : "Server Error")}`;

  wrap(W, "fetch", (call, _self, args) => {
    const made = new Error();
    const answer = call();
    if (!(answer instanceof Promise)) return answer;
    const asked = () => {
      const [target, options] = args;
      const request = typeof target === "object" && target !== null && "method" in target ? target : null;
      const url = new URL(request ? request.url : String(target), document.baseURI).href;
      return { method: String(options?.method || request?.method || "GET").toUpperCase(), url };
    };
    return answer.then(
      (response) => {
        if (response.status >= 400) {
          watch("request", () => {
            const { method, url } = asked();
            return failedRequest(method, url, answered(response.status, response.statusText), made);
          });
        }
        return response;
      },
      (reason) => {
        if (reason?.name !== "AbortError") {
          if (isError(reason)) told.add(reason);
          watch("request", () => {
            const { method, url } = asked();
            return failedRequest(method, url, `Failed: ${text(reason)}`, made);
          });
        }
        throw reason;
      },
    );
  });

  const requests = new WeakMap();
  wrap(W.XMLHttpRequest?.prototype, "open", (call, self, args) => {
    const opened = call();
    const known = requests.has(self);
    requests.set(self, { args, made: new Error() });
    if (known) return opened;
    const failed = (what) =>
      watch("request", () => {
        const { args: [method, url], made } = requests.get(self);
        return failedRequest(String(method).toUpperCase(), new URL(String(url), document.baseURI).href, what, made);
      });
    self.addEventListener("load", () => {
      if (self.status >= 400) failed(answered(self.status, self.statusText));
    });
    self.addEventListener("error", () => failed("Failed with no answer"));
    self.addEventListener("timeout", () => failed("Timed out"));
    return opened;
  });

  const again = () => {
    for (const group of groups.values()) {
      group.sent = false;
      unsent.add(group);
    }
    schedule();
  };

  // A page left behind cancels its requests, which isn't a failure of theirs.
  W.addEventListener("pagehide", () => {
    left = true;
  });
  W.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    left = false;
    again();
  });

  Object.defineProperty(W, KEY, {
    value: Object.freeze({
      again,
      clear: () => {
        groups = new Map();
        unsent = new Set();
        latest = {};
        more = 0;
      },
    }),
  });
})();
