import { useEffect, useState } from "react";
import { LocalNetworkBlocked } from "../../../bridge/commands";
import { isMac } from "../../platform";

const RECHECK_MS = 3000;

// Whether macOS keeps lpm off this network. Asked again when lpm comes back to
// the front, and while it is off every few seconds: System Settings, where it is
// turned on, usually stays in front.
export function useLocalNetworkBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!isMac) return;
    let left = false;
    const check = () => {
      if (document.hidden) return;
      LocalNetworkBlocked()
        .then((is: boolean | null) => {
          if (!left) setBlocked(!!is);
        })
        .catch(() => {});
    };
    check();
    window.addEventListener("focus", check);
    const again = blocked ? setInterval(check, RECHECK_MS) : undefined;
    return () => {
      left = true;
      window.removeEventListener("focus", check);
      clearInterval(again);
    };
  }, [blocked]);
  return blocked;
}
