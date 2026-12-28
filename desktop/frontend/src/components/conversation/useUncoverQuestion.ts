import { useEffect } from "react";
import { EventsOn } from "../../../bridge/runtime";
import { coverKey, LEAVE_VIEW } from "../../agentDialogCover";
import { isDelivering, screenRows } from "../../conversation/agentScreen";
import { isDriven } from "../../conversation/driving";
import { sendTerminalInput } from "../../terminal-io";
import { interactivePaneOutputAt } from "../InteractivePane";

const POLL_MS = 400;
// Pressed again before Claude has drawn, a key would do something else: open the
// view it left, or turn down the question a panel hid.
const DRAWN_MS = 1500;
const pressed = new Map<string, { key: string; at: number; screen: string }>();

/** While an agent `waits` on something its screen doesn't show, puts away what the
 *  person left open over it (agentDialogCover.ts): it takes none of the question's keys.
 *  What lpm opened, or is typing there, it leaves to lpm. */
export function useUncoverQuestion(terminalId: string, waits: boolean): void {
  useEffect(() => {
    if (!waits) return;
    // Left alone until the terminal draws again.
    let settledAt = -1;
    const look = () => {
      if (isDriven(terminalId) || isDelivering(terminalId)) return;
      const before = pressed.get(terminalId);
      if (before && Date.now() - before.at < DRAWN_MS) return;
      const outputAt = interactivePaneOutputAt(terminalId);
      if (outputAt === settledAt) return;
      const rows = screenRows(terminalId);
      const key = coverKey(rows);
      if (!key) {
        settledAt = outputAt;
        return;
      }
      const screen = rows.join("\n");
      // An agent that is stuck draws nothing, and takes every key once it goes on.
      if (key !== LEAVE_VIEW && before?.key === key && before.screen === screen) return;
      pressed.set(terminalId, { key, at: Date.now(), screen });
      void sendTerminalInput(terminalId, key);
    };
    // The Mac presses it too, for a phone that shows the question (remote/uncover.rs).
    const off = EventsOn(`pty-uncover-${terminalId}`, (key: string) => {
      pressed.set(terminalId, { key, at: Date.now(), screen: screenRows(terminalId).join("\n") });
    });
    look();
    const timer = setInterval(look, POLL_MS);
    return () => {
      clearInterval(timer);
      off();
    };
  }, [terminalId, waits]);
}
