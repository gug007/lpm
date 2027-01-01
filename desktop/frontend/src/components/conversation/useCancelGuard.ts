import { useEffect, useRef, useState } from "react";
import type { AgentDialog } from "../../agentDialog";

const ARMED_MS = 3000;

/** Marks what cancels the questions while the guard waits for a second Esc. */
export const CANCELS = "data-cancels-questions";

/** Keeps one Esc from dropping the answers a set of questions already has: the first
 *  only asks, and what it says is `warning` until a second Esc, anything else, or
 *  three seconds. */
export function useCancelGuard(dialog: AgentDialog | null) {
  // The last tab is Submit.
  const answers = dialog?.tabs?.slice(0, -1).filter((tab) => tab.done).length ?? 0;
  const armed = useRef(false);
  const [asking, setAsking] = useState(false);
  const arm = (on: boolean) => {
    armed.current = on;
    setAsking(on);
  };

  useEffect(() => {
    if (!asking) return;
    const disarm = () => arm(false);
    const onKey = (e: KeyboardEvent) => e.key !== "Escape" && disarm();
    const onPointer = (e: PointerEvent) =>
      !(e.target instanceof Element && e.target.closest(`[${CANCELS}]`)) && disarm();
    const timer = setTimeout(disarm, ARMED_MS);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, [asking]);

  /** Whether to cancel now. */
  const confirm = () => {
    const go = armed.current || answers === 0;
    arm(!go);
    return go;
  };

  const warning = asking && answers > 0 ? `Esc again drops your ${answers === 1 ? "answer" : `${answers} answers`}` : null;
  return { warning, confirm };
}
