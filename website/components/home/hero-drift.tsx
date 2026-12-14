import type { ReactNode } from "react";
import { AppWindow, Server, Smartphone, SquareTerminal, Watch } from "lucide-react";
import { OS_NAMES } from "@/lib/downloads";
import { AgentMark, type Agent } from "./agent-mark";
import { AGENTS } from "./hero-agents";
import { AndroidMark } from "./android-mark";
import { HeroDriftPause } from "./hero-drift-pause";
import { OsIcon } from "./os-icon";

type Spot = {
  // Across the gutter, from its outer edge (0) to the content (1).
  across: number;
  top: number;
  size: number;
};

type Tile = Spot & { label: string; mark: ReactNode };

const MARK = "h-1/2 w-1/2";
const STROKE = 1.75;

const AGENT_SPOTS: Record<Agent, Spot> = {
  claude: { across: 0.2, top: 150, size: 68 },
  codex: { across: 0.95, top: 248, size: 56 },
  gemini: { across: 0.05, top: 344, size: 60 },
  opencode: { across: 0.78, top: 446, size: 50 },
  cursor: { across: 0.24, top: 540, size: 54 },
};

const AGENT_TILES: Tile[] = [
  ...AGENTS.map(({ agent, label }) => ({
    label,
    mark: <AgentMark agent={agent} className={MARK} />,
    ...AGENT_SPOTS[agent],
  })),
  {
    label: "Any CLI agent",
    mark: <SquareTerminal className={MARK} strokeWidth={STROKE} />,
    across: 0.95,
    top: 616,
    size: 44,
  },
];

const PLATFORM_TILES: Tile[] = [
  { label: OS_NAMES.macos, mark: <OsIcon os="macos" className={MARK} />, across: 0.2, top: 140, size: 64 },
  { label: OS_NAMES.windows, mark: <OsIcon os="windows" className={MARK} />, across: 0.98, top: 206, size: 52 },
  { label: OS_NAMES.linux, mark: <OsIcon os="linux" className={MARK} />, across: 0, top: 278, size: 54 },
  { label: "Servers over SSH", mark: <Server className={MARK} strokeWidth={STROKE} />, across: 0.8, top: 340, size: 58 },
  { label: "Any browser, shared tab", mark: <AppWindow className={MARK} strokeWidth={STROKE} />, across: 0.1, top: 418, size: 48 },
  { label: "iPhone", mark: <Smartphone className={MARK} strokeWidth={STROKE} />, across: 0.96, top: 468, size: 54 },
  { label: "Android", mark: <AndroidMark className={MARK} />, across: 0.24, top: 532, size: 50 },
  { label: "Apple Watch", mark: <Watch className={MARK} strokeWidth={STROKE} />, across: 0.86, top: 600, size: 46 },
];

// Each gutter runs from 1.25rem in from the window's edge to 2rem short of the
// demo stage, the widest thing in the hero.
const GUTTER =
  "absolute top-0 h-full w-[min(18rem,calc(50%-var(--demo-stage-w)/2-3.25rem))]";
const CAPTION =
  "absolute inset-x-0 top-[100px] text-[10.5px] font-semibold uppercase leading-snug tracking-[0.16em] text-gray-400 dark:text-gray-500";

function tiles(list: Tile[], side: "left" | "right", tone: string) {
  return list.map(({ label, mark, across, top, size }, i) => (
    <div
      key={label}
      className="group pointer-events-auto absolute"
      style={{ top, [side]: `calc((100% - ${size}px) * ${across})` }}
    >
      <div
        className="drift-bob"
        style={{ animationDuration: `${9 + ((i * 7) % 5)}s`, animationDelay: `-${(i * 2.3) % 9}s` }}
      >
        <div
          className={`flex items-center justify-center rounded-[30%] border border-gray-200/90 bg-white/90 shadow-[0_16px_32px_-16px_rgba(15,23,42,0.35)] transition-transform duration-200 group-hover:scale-110 dark:border-gray-800 dark:bg-gray-900/90 dark:shadow-black/60 ${tone}`}
          style={{ width: size, height: size }}
        >
          {mark}
        </div>
      </div>
      <span
        className={`pointer-events-none absolute ${side === "left" ? "left-0" : "right-0"} top-full mt-2 whitespace-nowrap rounded-full bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 dark:bg-white dark:text-gray-900`}
      >
        {label}
      </span>
    </div>
  ));
}

// Wide screens keep the margins beside the hero and the demo for what lpm
// works with: the agents it runs on the left, in their own colours, and on
// the right, in grey, where it runs and where it reaches you.
export function HeroDrift() {
  return (
    <HeroDriftPause className="pointer-events-none absolute inset-x-0 top-0 hidden h-[720px] overflow-x-clip gutters:block">
      <div className={`${GUTTER} right-[calc(50%+var(--demo-stage-w)/2+2rem)]`}>
        <span className={`${CAPTION} text-left`}>Agents</span>
        {tiles(AGENT_TILES, "left", "text-gray-900 dark:text-gray-100")}
      </div>
      <div className={`${GUTTER} left-[calc(50%+var(--demo-stage-w)/2+2rem)]`}>
        <span className={`${CAPTION} text-right`}>Platforms</span>
        {tiles(PLATFORM_TILES, "right", "text-slate-700 dark:text-gray-300")}
      </div>
    </HeroDriftPause>
  );
}
