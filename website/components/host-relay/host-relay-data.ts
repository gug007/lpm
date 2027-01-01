import { PERMISSION_PUSH, type Push } from "@/components/home/paired-devices-data";

export const HOSTS = {
  linux: { name: "Linux server", sub: "over SSH, no screen", machine: "build-box" },
  macmini: { name: "Mac mini", sub: "at home, always on", machine: "mac-mini" },
};

export type HostKind = keyof typeof HOSTS;

export const WAITING_PUSH: Push = { ...PERMISSION_PUSH, title: "saas-app" };

// Where the agent's question is travelling. While it is anywhere but "none",
// the agent is waiting on an answer.
type Wire = "none" | "laptop" | "phone" | "watch";

export type Frame = {
  step: number;
  lidClosed: boolean;
  laptopAlert: boolean;
  wire: Wire;
  phoneNotified: boolean;
  phoneExpanded: boolean;
  watchNotified: boolean;
  watchExpanded: boolean;
  elapsed: string;
};

export const STEPS = [
  "Lid open: your laptop chimes",
  "Lid shut: the run goes on",
  "Your phone and watch get the question",
  "Lid open again: it's all still there",
];

const START: Frame = {
  step: 0,
  lidClosed: false,
  laptopAlert: false,
  wire: "none",
  phoneNotified: false,
  phoneExpanded: false,
  watchNotified: false,
  watchExpanded: false,
  elapsed: "4m",
};

// Each beat waits this long after the one before it, then applies its change.
const BEATS: [number, Partial<Frame>][] = [
  [2400, START],
  [1300, { wire: "laptop" }],
  [800, { laptopAlert: true }],
  [2200, { laptopAlert: false, wire: "none", elapsed: "5m" }],
  [1000, { step: 1, lidClosed: true }],
  [2000, { step: 2, wire: "phone", elapsed: "8m" }],
  [800, { phoneNotified: true }],
  [900, { phoneExpanded: true, wire: "watch" }],
  [800, { watchNotified: true }],
  [900, { watchExpanded: true }],
  [2400, { wire: "none", phoneNotified: false, phoneExpanded: false, watchNotified: false, watchExpanded: false, elapsed: "9m" }],
  [1100, { step: 3, lidClosed: false }],
];

export const FRAMES: Frame[] = BEATS.reduce<Frame[]>((frames, [, patch]) => {
  frames.push({ ...(frames.at(-1) ?? START), ...patch });
  return frames;
}, []);

export const WAITS = BEATS.map(([wait]) => wait);

// Reduced motion holds the frame that carries the point: lid shut, and the
// question open on both the phone and the watch.
export const STILL = FRAMES.findIndex((f) => f.watchExpanded);

// The frame that shows each step best.
export const STEP_FRAMES = [
  FRAMES.findIndex((f) => f.laptopAlert),
  FRAMES.findIndex((f) => f.step === 1),
  STILL,
  FRAMES.length - 1,
];
