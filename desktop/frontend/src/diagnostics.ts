export type DiagnosticLevel = "debug" | "info" | "warn" | "error";

export interface DiagnosticEntry {
  timestamp: string;
  level: DiagnosticLevel;
  event: string;
  message: string;
  surface: string;
  details?: unknown;
}

export interface DiagnosticsEnvironment {
  version: string;
  platform: string;
  surface: string;
  userAgent: string;
  viewport: string;
  theme: string;
}

export interface ReportedError {
  event: string;
  error: Error;
  details?: unknown;
}

export interface DiagnosticsReportInput {
  error: unknown;
  componentStack?: string;
  environment: DiagnosticsEnvironment;
  entries?: DiagnosticEntry[];
  generatedAt?: string;
}

const SENSITIVE_KEY =
  /(?:authorization|api.?key|password|passphrase|private.?key|secret|token)/i;
const MAX_STRING_LENGTH = 6000;
const MAX_ARRAY_LENGTH = 30;
const MAX_OBJECT_KEYS = 40;

export class DiagnosticBuffer {
  private readonly entries: DiagnosticEntry[] = [];

  constructor(private readonly capacity: number) {}

  push(entry: DiagnosticEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.capacity) {
      this.entries.splice(0, this.entries.length - this.capacity);
    }
  }

  snapshot(): DiagnosticEntry[] {
    return this.entries.map((entry) => ({
      ...entry,
      details: sanitizeDiagnosticValue(entry.details),
    }));
  }
}

const diagnosticBuffer = new DiagnosticBuffer(100);
let currentSurface = "unknown";
let initialized = false;
let reportedErrorListener: ((reported: ReportedError) => void) | null = null;

// Who else hears of every reported error (crashReports.ts). One listener: the
// last one set replaces the one before it.
export function onReportedError(
  listener: ((reported: ReportedError) => void) | null,
): void {
  reportedErrorListener = listener;
}

// A folder name in a path can contain single spaces, so only the last part of a
// path ends at a space. Every pattern captures (root)(separator)(first folder)
// or (root)(separator)(only part). crashreport.rs builds the same ones.
const PATH_PART = String.raw`[^\s/\\"'\x60:]+`;
const PATH_NAME = `${PATH_PART}(?: ${PATH_PART})*`;
const PATH_TAIL = String.raw`([\\/]+)(?:(${PATH_NAME})[\\/]+(?:${PATH_NAME}[\\/]+)*(?:${PATH_PART})?|(${PATH_PART}))`;
const HOME_PATH = new RegExp(`(~)${PATH_TAIL}`, "g");
const DRIVE_PATH = new RegExp(String.raw`\b([a-z]:)${PATH_TAIL}`, "gi");
const MOUNT_PATH = new RegExp(String.raw`\B(/(?:Volumes|mnt|media))${PATH_TAIL}`, "g");
const TOOLCHAIN_FOLDER = /^\.(?:cargo|rustup)$/i;
const APP_FOLDER = /^(?:\..+|appdata|library)$/i;
const SYSTEM_FOLDER = /^(?:program files(?: \(x86\))?|programdata|windows)$/i;

// The folders and files in a path are the owner's projects, so a path keeps only
// its root, and under the home folder the app folder it's in. Rust dependency
// sources stay whole: a panic in one names the crate.
function shortenPaths(value: string): string {
  return value
    .replace(HOME_PATH, (match, root: string, sep: string, folder?: string, file?: string) => {
      const name = folder ?? file ?? "";
      if (TOOLCHAIN_FOLDER.test(name)) return match;
      if (!APP_FOLDER.test(name)) return `${root}${sep}…`;
      return folder ? `${root}${sep}${folder}${sep}…` : match;
    })
    .replace(DRIVE_PATH, (match, root: string, sep: string, folder?: string, file?: string) =>
      SYSTEM_FOLDER.test(folder ?? file ?? "") ? match : `${root}${sep}…`,
    )
    .replace(MOUNT_PATH, (_match, root: string, sep: string) => `${root}${sep}…`);
}

export function redactDiagnosticString(value: string): string {
  return shortenPaths(
    value.replace(/(?:\/Users\/|\/home\/|\b[a-z]:[\\/]+Users[\\/]+)[^/\\\s:"'\x60]+/gi, "~"),
  )
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED]")
    .replace(
      /(^|[^a-z0-9])((?:authorization|api[_-]?key|password|passphrase|private[_-]?key|secret|token)(?:[_-][a-z0-9]+)*\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      "$1$2[REDACTED]",
    )
    .replace(
      /([?&](?:authorization|api[_-]?key|password|passphrase|private[_-]?key|secret|token)=)[^&#\s]*/gi,
      "$1[REDACTED]",
    )
    .slice(0, MAX_STRING_LENGTH);
}

function diagnosticValue(
  value: unknown,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactDiagnosticString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "symbol" || typeof value === "function")
    return String(value);
  if (depth >= 5) return "[MAX_DEPTH]";

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactDiagnosticString(value.message),
      stack: value.stack ? redactDiagnosticString(value.stack) : undefined,
      cause:
        value.cause === undefined
          ? undefined
          : diagnosticValue(value.cause, seen, depth + 1),
    };
  }

  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "object") return String(value);
  if (seen.has(value)) return "[CIRCULAR]";
  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_LENGTH)
      .map((item) => diagnosticValue(item, seen, depth + 1));
  }

  const entries = Object.entries(value).slice(0, MAX_OBJECT_KEYS);
  return Object.fromEntries(
    entries.map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key)
        ? "[REDACTED]"
        : diagnosticValue(item, seen, depth + 1),
    ]),
  );
}

export function sanitizeDiagnosticValue(value: unknown): unknown {
  try {
    return diagnosticValue(value, new WeakSet(), 0);
  } catch {
    return "[UNSERIALIZABLE]";
  }
}

export function normalizeError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === "string") return new Error(value);
  const sanitized = sanitizeDiagnosticValue(value);
  try {
    return new Error(JSON.stringify(sanitized) ?? "Unknown error");
  } catch {
    return new Error("Unknown error");
  }
}

function writeStructuredConsole(entry: DiagnosticEntry): void {
  try {
    const output = JSON.stringify(entry);
    if (entry.level === "error") console.error(output);
    else if (entry.level === "warn") console.warn(output);
    else if (entry.level === "debug") console.debug(output);
    else console.info(output);
  } catch {
    return;
  }
}

export function logDiagnostic(
  level: DiagnosticLevel,
  event: string,
  message: string,
  details?: unknown,
): DiagnosticEntry {
  const entry: DiagnosticEntry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    message: redactDiagnosticString(message),
    surface: currentSurface,
    details:
      details === undefined ? undefined : sanitizeDiagnosticValue(details),
  };
  diagnosticBuffer.push(entry);
  writeStructuredConsole(entry);
  return entry;
}

export function reportError(
  event: string,
  error: unknown,
  details?: unknown,
): DiagnosticEntry {
  const normalized = normalizeError(error);
  const entry = logDiagnostic("error", event, normalized.message, {
    error: normalized,
    context: details,
  });
  try {
    reportedErrorListener?.({ event, error: normalized, details });
  } catch {
    // Reporting an error must never raise another one.
  }
  return entry;
}

export function getDiagnosticEntries(): DiagnosticEntry[] {
  return diagnosticBuffer.snapshot();
}

export function getDiagnosticSurface(): string {
  return currentSurface;
}

// Monaco drops work it no longer needs by rejecting with this error, and
// ignores it wherever it catches it. On WebKit its clipboard helper leaves one
// unwatched after a refused write, which is no fault of the app's.
function isEditorCancellation(reason: unknown): boolean {
  return reason instanceof Error && reason.name === "Canceled" && reason.message === "Canceled";
}

// xterm's WebGL renderer rebuilds itself when the webview hands back a lost GPU
// context, and throws if the GPU process goes away again halfway through. Its
// glyph atlas reads every glyph back from a scratch canvas, and WebKit throws
// InvalidStateError when it can't read that canvas back, as when the GPU process
// is gone; the glyph is drawn again the next time it's needed. The terminal
// keeps drawing afterwards.
function isTerminalRendererGpuLoss(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const stack = error.stack ?? "";
  return (
    (error.message === "value must not be falsy" && stack.includes("_initializeWebGLState")) ||
    (error.name === "InvalidStateError" && stack.includes("_drawToCache"))
  );
}

// Monaco warns of a "potential listener LEAK" once 200 listeners wait on its list
// of languages, and throws the warning from a timer. Every open text model is one
// of them, and the Review pane keeps two models for each file it has shown, so a
// review of a hundred or so files trips it. A real runaway leak still ends in
// Monaco refusing new listeners, which stays reported.
const EDITOR_LEAK_WARNING =
  /^\[[0-9a-f]+\] potential listener LEAK detected, having \d+ listeners already\./;

function isEditorLeakWarning(error: unknown): boolean {
  return error instanceof Error && EDITOR_LEAK_WARNING.test(error.message);
}

// Monaco rethrows, from a timer, the TypeScript worker running out of stack on a
// long `a + b + …` chain (generated or minified code) while it outlines a diff
// to name its folded regions. That file's folds go unnamed; the editor carries on.
const EDITOR_WORKER_STACK_OVERFLOW = /^Maximum call stack size exceeded\.?\n\n.*\/ts\.worker\b/s;

function isEditorWorkerStackOverflow(error: unknown): boolean {
  return error instanceof Error && EDITOR_WORKER_STACK_OVERFLOW.test(error.message);
}

// When a resize observer's callback resizes something it watches, the webview
// holds the rest of that frame's notifications for the next one and says so with
// an error event that carries no Error. Nothing threw and nothing is lost.
const RESIZE_OBSERVER_LOOP =
  /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/;

function isResizeObserverLoop(event: ErrorEvent): boolean {
  return event.error == null && RESIZE_OBSERVER_LOOP.test(event.message ?? "");
}

export function initializeDiagnostics(surface: string): void {
  currentSurface = surface;
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("error", (event) => {
    if (
      isTerminalRendererGpuLoss(event.error) ||
      isEditorLeakWarning(event.error) ||
      isEditorWorkerStackOverflow(event.error) ||
      isResizeObserverLoop(event)
    ) {
      return;
    }
    reportError("window.error", event.error ?? event.message, {
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (isEditorCancellation(event.reason)) return;
    reportError("window.unhandled_rejection", event.reason);
  });

  logDiagnostic("info", "app.diagnostics_ready", "Diagnostics initialized");
}

export function formatDiagnosticsReport(input: DiagnosticsReportInput): string {
  const error = normalizeError(input.error);
  const failure = sanitizeDiagnosticValue({
    name: error.name,
    message: error.message,
    stack: error.stack,
    componentStack: input.componentStack,
  });
  const environment = sanitizeDiagnosticValue(input.environment);
  const entries = input.entries ?? getDiagnosticEntries();

  return [
    "lpm diagnostics",
    `Generated: ${input.generatedAt ?? new Date().toISOString()}`,
    "",
    "Environment",
    JSON.stringify(environment, null, 2),
    "",
    "Failure",
    JSON.stringify(failure, null, 2),
    "",
    `Recent events (${entries.length})`,
    ...entries.map((entry) => JSON.stringify(sanitizeDiagnosticValue(entry))),
  ].join("\n");
}
