import type { CommandMap } from "../backend";

// The demo has no page to click on, so a pick waits until it's stopped.
let stop: (() => void) | null = null;

export const browserCommands: CommandMap = {
  pick_in_browser: () =>
    new Promise<null>((resolve) => {
      stop?.();
      stop = () => resolve(null);
    }),
  cancel_browser_pick: () => {
    stop?.();
    stop = null;
    return null;
  },
  name_browser_pick: () => null,
  step_browser_pick: () => null,
  send_browser_pick: () => null,
};
