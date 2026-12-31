import { useEffect, useRef } from "react";
import { EventsOn } from "../../../bridge/runtime";
import { onBrowserKeys, type BrowserKey } from "../../browserKeys";

/** Takes the browser tab's Find and zoom shortcuts, pressed in lpm or on its page. */
export function useBrowserKeys(id: string, press: (key: BrowserKey) => void): void {
  const latest = useRef(press);
  latest.current = press;

  useEffect(() => {
    const act = (key: BrowserKey) => latest.current(key);
    const stops = [
      onBrowserKeys(id, act),
      EventsOn("browser-key", (p?: { id: string; act: BrowserKey }) => {
        if (p?.id === id) act(p.act);
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [id]);
}
