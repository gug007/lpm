import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { EventsOn } from "../../../bridge/runtime";
import { useSweep } from "../../hooks/useSweep";
import type { KeepAwakeStatus, OpenFromPhone } from "../../mobile/reachStatus";
import type { PhoneDevice } from "../../mobile/phoneStatus";
import { mergeRefreshedState } from "../../remoteStatus";
import type { MobileCommands } from "../settings/mobileCommands";

// A connected machine's phones and server don't announce changes here, so its
// state is read again this often while shown, which is also what brings the
// page back once a machine that gave no answer does.
const POLL = { firstDelayMs: 3000, everyMs: 3000, focusThrottleMs: 0 };

export interface RemoteStateShape {
  enabled: boolean;
  port: number;
  tailscale: boolean;
  keepAwake: boolean;
  keepAwakeStatus: KeepAwakeStatus;
  openFromPhone: OpenFromPhone;
  running: boolean;
  host: string | null;
  tailscaleHost: string | null;
  identityRotated: boolean;
  identityCode: string;
  hasPendingCode: boolean;
  bindError: string | null;
  configError: string | null;
  devices: PhoneDevice[];
}

// What an older lpm leaves out of its answer. Never shown as an answer itself.
const DEFAULT_STATE: RemoteStateShape = {
  enabled: false,
  port: 8765,
  tailscale: true,
  keepAwake: false,
  keepAwakeStatus: "off",
  openFromPhone: { supported: false, on: false },
  running: false,
  host: null,
  tailscaleHost: null,
  identityRotated: false,
  identityCode: "",
  hasPendingCode: false,
  bindError: null,
  configError: null,
  devices: [],
};

export function asRemoteState(answer: unknown): RemoteStateShape {
  return { ...DEFAULT_STATE, ...(answer as Partial<RemoteStateShape>) };
}

export interface MobileState {
  state: RemoteStateShape;
  setState: Dispatch<SetStateAction<RemoteStateShape>>;
  /** False until the machine has answered once: `state` is made up before then. */
  loaded: boolean;
  /** Why the last read got no answer; null once one does. */
  unread: unknown;
  refresh: () => Promise<RemoteStateShape | null>;
}

/** A machine's phone server and paired devices, kept as fresh as it allows. */
export function useMobileState(mobile: MobileCommands, local: boolean): MobileState {
  const [state, setState] = useState<RemoteStateShape>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [unread, setUnread] = useState<unknown>(null);
  const reports = useRef(0);
  const asked = useRef(0);
  const answered = useRef(0);

  const refresh = useCallback(async (): Promise<RemoteStateShape | null> => {
    const seen = reports.current;
    const turn = ++asked.current;
    // A slow read must not undo what a later one found.
    const latest = () => turn > answered.current && !!(answered.current = turn);
    try {
      const answer = await mobile.state();
      if (!answer) throw "";
      const fresh = asRemoteState(answer);
      if (latest()) {
        setState((prev) => mergeRefreshedState(prev, fresh, reports.current !== seen));
        setLoaded(true);
        setUnread(null);
      }
      return fresh;
    } catch (err) {
      if (latest()) setUnread(err ?? "");
      return null;
    }
  }, [mobile]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useSweep(async () => void (await refresh()), !local, POLL);

  useEffect(() => {
    if (!local) return;
    const offDevices = EventsOn("remote-devices-changed", () => {
      void refresh();
    });
    const offServer = EventsOn(
      "remote-server-changed",
      (payload: { running?: boolean; error?: string | null }) => {
        reports.current += 1;
        setState((s) => ({
          ...s,
          running: !!payload?.running,
          bindError: payload?.error ?? null,
        }));
      },
    );
    return () => {
      if (typeof offDevices === "function") offDevices();
      if (typeof offServer === "function") offServer();
    };
  }, [refresh, local]);

  return { state, setState, loaded, unread, refresh };
}
