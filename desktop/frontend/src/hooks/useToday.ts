import { useSyncExternalStore } from "react";
import { addDays, startOfDay } from "../sendLater/time";

const today = () => startOfDay(Date.now());

// One wait for midnight while the window is shown, and a look on its return.
function onNewDay(onChange: () => void) {
  let timer: number | undefined;
  const wait = () => {
    window.clearTimeout(timer);
    if (document.hidden) return;
    timer = window.setTimeout(look, addDays(today(), 1) - Date.now());
  };
  const look = () => {
    onChange();
    wait();
  };
  document.addEventListener("visibilitychange", look);
  wait();
  return () => {
    document.removeEventListener("visibilitychange", look);
    window.clearTimeout(timer);
  };
}

/** When today started, for labels such as "Today" that go stale at midnight. */
export const useToday = (): number => useSyncExternalStore(onNewDay, today);
