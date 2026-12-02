import { useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { LOCAL_MOBILE } from "../components/settings/mobileCommands";

// Whether a phone is paired with this machine, following phones as they pair
// and are removed.
export function usePhonePaired(): boolean {
  const [paired, setPaired] = useState(false);

  useEffect(() => {
    let live = true;
    const refresh = () =>
      LOCAL_MOBILE.state()
        .then((s) => {
          const devices = (s as { devices?: unknown[] } | null)?.devices;
          if (live) setPaired(Array.isArray(devices) && devices.length > 0);
        })
        .catch(() => {});
    void refresh();
    const off = EventsOn("remote-devices-changed", () => void refresh());
    return () => {
      live = false;
      off();
    };
  }, []);

  return paired;
}
