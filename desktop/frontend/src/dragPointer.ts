import type { PointerEvent as ReactPointerEvent } from "react";
import { PointerSensor, type PointerSensorOptions } from "@dnd-kit/core";

// On macOS a control-click is a right-click: it opens the button's context
// menu, and a pending drag would block that menu and could start moving the
// button under it.
export class PrimaryPointerSensor extends PointerSensor {
  static activators = PointerSensor.activators.map((activator) => ({
    ...activator,
    handler: (event: ReactPointerEvent, options: PointerSensorOptions) =>
      !event.nativeEvent.ctrlKey && activator.handler(event, options),
  }));
}

// dnd-kit stops the click that ends a drop, but not one that follows a
// cancel: after an Escape mid-drag, letting go over a button would run it.
// The next press is a fresh gesture, so it lifts the block.
// It belongs to the press being let go: it ends right after the release (the
// click fires in the same task), at a key press, or soon in any case, so a
// later keyboard or scripted click is never eaten.
export function swallowNextClick(): void {
  const swallow = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    lift();
  };
  const afterRelease = () => setTimeout(lift, 0);
  const timer = setTimeout(() => lift(), 1000);
  const lift = () => {
    clearTimeout(timer);
    window.removeEventListener("click", swallow, true);
    window.removeEventListener("pointerdown", lift, true);
    window.removeEventListener("keydown", lift, true);
    window.removeEventListener("pointerup", afterRelease, true);
  };
  window.addEventListener("click", swallow, true);
  window.addEventListener("pointerdown", lift, true);
  window.addEventListener("keydown", lift, true);
  window.addEventListener("pointerup", afterRelease, true);
}
