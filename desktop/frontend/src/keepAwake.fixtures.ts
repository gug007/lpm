import type { KeepAwakeState } from "./keepAwake";

/** Keep awake while it is off, for tests to start from. */
export const KEEP_AWAKE_OFF: KeepAwakeState = {
  supported: true,
  screenSupported: true,
  mode: "off",
  active: false,
  agents: 0,
  waiting: 0,
  countWaiting: true,
  agentsAfter: false,
  sharing: false,
  reach: null,
  sleepAfter: false,
  canSleep: true,
  canLock: true,
  endsIn: null,
  tailMinutes: 5,
  screen: false,
  battery: true,
  floor: 20,
  power: "idle",
};
