import { useRef, useState } from "react";
import { useEventListener } from "./useEventListener";
import type { HeldCombos } from "../shortcutParse";
import { captureShortcut, type CaptureResult } from "../shortcutRecord";
import { useKeyRecorder } from "./useKeyRecorder";

interface Options {
  reserved?: HeldCombos;
  allowed?: ReadonlySet<string>;
  // Reads a key press while recording; lpm's own shortcuts by default.
  capture?: (event: KeyboardEvent) => CaptureResult;
  onCapture: (canonical: string) => void;
}

interface ShortcutCapture {
  recording: boolean;
  hint: string | null;
  toggle: () => void;
}

// Records a keyboard combo. WKWebView doesn't focus a <button> on click, so a
// button-level onKeyDown never fires: presses come from the window instead (see
// shortcutTrap.ts), which also keeps the combo from lpm's own shortcuts. Esc, a
// press of the mouse anywhere else, another recorder starting and the window
// losing focus all end the wait with the keys as they were.
export function useShortcutCapture({ reserved, allowed, capture, onCapture }: Options): ShortcutCapture {
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  // The mouse went down somewhere. Keys stop landing here at once, but the row
  // keeps its size until the click is over: changing it any sooner would move
  // what was pressed from under the pointer and lose the click.
  const pressed = useRef(false);

  const stop = () => {
    pressed.current = false;
    setRecording(false);
    setHint(null);
  };

  const take = (event: KeyboardEvent) => {
    if (pressed.current) return stop();
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") return stop();
    const result = capture ? capture(event) : captureShortcut(event, reserved, allowed);
    if (result.kind === "ignore") return;
    if (result.kind === "hint") return setHint(result.text);
    onCapture(result.canonical);
    stop();
  };

  const latest = useKeyRecorder(recording, { take, stop });

  const afterClick = () => {
    if (pressed.current) setTimeout(() => latest.current.stop(), 0);
  };
  useEventListener("pointerdown", () => void (pressed.current = true), window, recording, true);
  useEventListener("pointerup", afterClick, window, recording, true);
  useEventListener("pointercancel", afterClick, window, recording, true);
  // Dragging the window by its title bar takes the release with it.
  useEventListener("pointermove", (event) => event.buttons === 0 && afterClick(), window, recording, true);
  // The keyboard moved to another field without a mouse, as VoiceOver does.
  useEventListener("focusin", () => !pressed.current && stop(), window, recording, true);
  useEventListener("blur", stop, window, recording);

  return {
    recording,
    hint,
    toggle: () => {
      pressed.current = false;
      setHint(null);
      setRecording((on) => !on);
    },
  };
}
