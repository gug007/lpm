import type { CommandMap } from "../backend";
import { DEFAULT_TAILNET_STATE } from "../../tailnetStatus";

// The sample machine's phone server, off and with no phone paired yet. There is
// none to reach it, so it only remembers what the page switches.
let server = {
  enabled: false,
  port: 8765,
  tailscale: true,
  keepAwake: false,
  keepAwakeStatus: "off",
  openFromPhone: { supported: true, on: false },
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

function change(patch: Partial<typeof server>) {
  server = { ...server, ...patch };
  return server;
}

export const mobileCommands: CommandMap = {
  remote_state: () => server,
  remote_set_config: ({ enabled, port, tailscale }) =>
    change({
      enabled: Boolean(enabled),
      running: Boolean(enabled),
      port: Number(port),
      tailscale: Boolean(tailscale),
    }),
  remote_set_keep_awake: ({ enabled }) => change({ keepAwake: Boolean(enabled) }),
  remote_set_open_from_phone: ({ enabled }) => change({ openFromPhone: { supported: true, on: Boolean(enabled) } }),
  tailnet_state: () => DEFAULT_TAILNET_STATE,
};
