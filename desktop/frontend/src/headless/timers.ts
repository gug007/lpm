// A browser's timers, as numbers: the app keeps, compares and clears timer ids
// as a browser hands them out. Animation frames come at a browser's pace; with
// nothing drawn, only the code that waits on one asks for them.
const FRAME_MS = 16;

type Handler = (...args: unknown[]) => void;

export function installTimers(): void {
  const nodeSetTimeout = globalThis.setTimeout;
  const nodeClearTimeout = globalThis.clearTimeout;
  const nodeSetInterval = globalThis.setInterval;
  const live = new Map<number, ReturnType<typeof nodeSetTimeout>>();
  let next = 1;

  const run = (handler: Handler | string, args: unknown[]) => {
    if (typeof handler === "function") handler(...args);
    else (0, eval)(handler);
  };

  const g = globalThis as unknown as Record<string, unknown>;
  g.setTimeout = (handler: Handler | string, ms?: number, ...args: unknown[]) => {
    const id = next++;
    live.set(
      id,
      nodeSetTimeout(() => {
        live.delete(id);
        run(handler, args);
      }, ms ?? 0),
    );
    return id;
  };
  g.setInterval = (handler: Handler | string, ms?: number, ...args: unknown[]) => {
    const id = next++;
    live.set(id, nodeSetInterval(() => run(handler, args), Math.max(ms ?? 0, 4)));
    return id;
  };
  // Node's clearTimeout ends an interval too.
  const clear = (id: unknown) => {
    if (typeof id !== "number") return;
    const timer = live.get(id);
    if (!timer) return;
    nodeClearTimeout(timer);
    live.delete(id);
  };
  g.clearTimeout = clear;
  g.clearInterval = clear;

  let frame: Map<number, (now: number) => void> | null = null;
  g.requestAnimationFrame = (callback: (now: number) => void) => {
    const id = next++;
    if (!frame) {
      const due = (frame = new Map());
      nodeSetTimeout(() => {
        frame = null;
        const now = performance.now();
        for (const cb of due.values()) cb(now);
      }, FRAME_MS);
    }
    frame.set(id, callback);
    return id;
  };
  g.cancelAnimationFrame = (id: number) => {
    frame?.delete(id);
  };
}
