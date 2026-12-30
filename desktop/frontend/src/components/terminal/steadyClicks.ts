import type { IDisposable, Terminal } from "@xterm/xterm";

/** How far, in pixels, the pointer may stray from its press and still click. */
const STRAY_PX = 5;

// Claude Code drops a click once a move is reported under it, even one that comes
// back, and one let go on another row: its "send now" does nothing when the hand
// shakes across the edge of a character. So while the pointer stays by its press, the
// program isn't told of its moves, and is told of the release where the press was.
// Past that it's a drag, reported as it goes: a selection still starts at the press.
export function steadyClicks(term: Terminal, host: HTMLElement): IDisposable {
  const win = host.ownerDocument.defaultView ?? window;
  let press = { x: 0, y: 0 };

  const strayed = (e: MouseEvent) => Math.hypot(e.clientX - press.x, e.clientY - press.y) > STRAY_PX;
  const end = () => {
    win.removeEventListener("mousemove", onMove, true);
    win.removeEventListener("mouseup", onUp, true);
  };
  const onMove = (e: MouseEvent) => {
    // Buttonless: a release the window never saw, or the link hover refresh, whose
    // moves are synthetic.
    if (!(e.buttons & 1)) {
      if (e.isTrusted) end();
      return;
    }
    if (strayed(e)) end();
    else e.stopPropagation();
  };
  const onUp = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (!strayed(e)) Object.defineProperties(e, { clientX: { value: press.x }, clientY: { value: press.y } });
    end();
  };
  const onDown = (e: MouseEvent) => {
    const reported =
      term.modes.mouseTrackingMode !== "none" && (!term.options.mouseEventsRequireAlt || e.altKey);
    if (e.button !== 0 || !reported) return;
    press = { x: e.clientX, y: e.clientY };
    win.addEventListener("mousemove", onMove, true);
    win.addEventListener("mouseup", onUp, true);
  };
  host.addEventListener("mousedown", onDown, true);

  return {
    dispose: () => {
      end();
      host.removeEventListener("mousedown", onDown, true);
    },
  };
}
