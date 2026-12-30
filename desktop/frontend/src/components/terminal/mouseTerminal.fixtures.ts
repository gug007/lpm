import { Terminal } from "@xterm/xterm";

const fakeContext = () =>
  new Proxy(
    { measureText: () => ({ width: 7 }) },
    { get: (t, p) => (p in t ? t[p as keyof typeof t] : () => {}) },
  );
HTMLCanvasElement.prototype.getContext = fakeContext as unknown as typeof HTMLCanvasElement.prototype.getContext;
if (typeof OffscreenCanvas !== "undefined") {
  OffscreenCanvas.prototype.getContext = fakeContext as unknown as typeof OffscreenCanvas.prototype.getContext;
}

export const CLAUDE_MOUSE_ON = "\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h";

type CoordsService = { getMouseReportCoords: (e: MouseEvent) => { col: number; row: number; x: number; y: number } };

/** A terminal for tests to click in, with what it sends. happy-dom lays nothing out, so
 *  xterm can't place a click on its grid: every cell is `width` by `height` pixels. */
export function openMouseTerminal({ width, height }: { width: number; height: number }) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const term = new Terminal({ cols: 80, rows: 24 });
  term.open(host);
  (term as unknown as { _core: { _mouseCoordsService: CoordsService } })._core._mouseCoordsService.getMouseReportCoords =
    (e) => ({ col: Math.floor(e.clientX / width), row: Math.floor(e.clientY / height), x: e.clientX, y: e.clientY });
  const sent: string[] = [];
  term.onData((d) => sent.push(d));
  return {
    term,
    host,
    sent,
    write: (data: string) => new Promise<void>((r) => term.write(data, r)),
    mouse: (type: "mousedown" | "mousemove" | "mouseup", clientX: number, clientY: number) => {
      const target = type === "mousedown" ? term.element!.querySelector(".xterm-screen")! : document;
      const buttons = type === "mouseup" ? 0 : 1;
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, clientX, clientY }));
    },
    dispose: () => {
      term.dispose();
      host.remove();
    },
  };
}
