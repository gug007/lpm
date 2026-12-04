import type { IDisposable, Terminal } from "@xterm/xterm";

const PROTOCOLS: Record<number, Terminal["modes"]["mouseTrackingMode"]> = {
  9: "x10",
  1000: "vt200",
  1002: "drag",
  1003: "any",
};
const isProtocol = (p: number | number[]): p is number => typeof p === "number" && p in PROTOCOLS;

// xterm starts reporting a drag at mousedown and stops for good on any change
// of mouse protocol, even one that lands back where it was. Claude Code
// re-sends its whole mouse setup (?1000h ?1002h ?1003h ?1006h) on some
// redraws, and ?1000h passes through press-and-release-only tracking, so a
// re-send mid-drag leaves the app a press and a release with no motion between:
// its selection never starts.
//
// So while the left button is held, a protocol switch waits. Each one replaces
// the last, so only the final one matters, and on release it's applied only if
// it differs from what's in force — a re-send never touches the terminal.
// Turning tracking off goes through at once: the app wants no more reports.
export function holdMouseModesWhileDragging(term: Terminal, host: HTMLElement): IDisposable {
  const win = host.ownerDocument.defaultView ?? window;
  let down = false;
  let holding = false;
  let wanted: number | null = null;
  let disposed = false;

  const set = term.parser.registerCsiHandler({ prefix: "?", final: "h" }, (params) => {
    if (!holding || !params.length || !params.every(isProtocol)) return false;
    wanted = params[params.length - 1] as number;
    return true;
  });
  const reset = term.parser.registerCsiHandler({ prefix: "?", final: "l" }, (params) => {
    if (holding && params.some(isProtocol)) wanted = null;
    return false;
  });

  // Runs once the output that arrived before the release is parsed, so a
  // switch it carried was still held, and a later one isn't overtaken.
  const settle = () => {
    if (down || disposed) return;
    holding = false;
    const mode = wanted;
    wanted = null;
    if (mode !== null && term.modes.mouseTrackingMode !== PROTOCOLS[mode]) term.write(`\x1b[?${mode}h`);
  };

  const unlisten = () => {
    win.removeEventListener("mouseup", onUp);
    win.removeEventListener("mousemove", onMove, true);
    win.removeEventListener("contextmenu", lift, true);
    win.removeEventListener("dragend", lift, true);
    win.removeEventListener("blur", lift);
  };
  const lift = () => {
    if (!down) return;
    down = false;
    unlisten();
    term.write("", settle);
  };
  const onUp = (e: MouseEvent) => {
    if (!(e.buttons & 1)) lift();
  };
  // A release the window never saw. Synthetic moves are skipped: the link
  // hover refresh fires buttonless ones on every mousedown.
  const onMove = (e: MouseEvent) => {
    if (e.isTrusted && !(e.buttons & 1)) lift();
  };
  const onDown = (e: MouseEvent) => {
    if (e.button !== 0 || down || disposed) return;
    down = true;
    holding = true;
    // Bubble phase on the window: xterm reports the release from the
    // document first, so the app sees it under the protocol it pressed in.
    win.addEventListener("mouseup", onUp);
    win.addEventListener("mousemove", onMove, true);
    win.addEventListener("contextmenu", lift, true);
    win.addEventListener("dragend", lift, true);
    win.addEventListener("blur", lift);
  };
  host.addEventListener("mousedown", onDown, true);

  return {
    dispose: () => {
      disposed = true;
      down = false;
      holding = false;
      wanted = null;
      unlisten();
      host.removeEventListener("mousedown", onDown, true);
      set.dispose();
      reset.dispose();
    },
  };
}
