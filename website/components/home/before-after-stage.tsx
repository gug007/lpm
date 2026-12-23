import type { CSSProperties } from "react";
import { LpmShot } from "./before-after-app-shot";
import { PILE_STAGE, PILE_STAGE_TALL, WINDOWS } from "./before-after-data";
import { SHOT } from "./before-after-shot";
import { PileWindowCard } from "./before-after-window";

// Both pictures stand on the same desk, so the only thing that changes between
// them is what is on it. Each panel sets 1em from its own width, so the
// drawings scale with the column instead of by breakpoint. Side by side they
// share a height: the grid splits the row by PANEL_ASPECT.
const PANEL =
  "relative isolate overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#e3e9f2,#b8c5d9)] ring-1 ring-black/[0.06] shadow-[0_24px_60px_-30px_rgba(0,0,0,0.45)] dark:bg-[linear-gradient(135deg,#3b4454,#1e232c)] dark:ring-white/10 dark:shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)]";

const LPM_STAGE = { w: 43, h: 36 };

export const PANEL_ASPECT = {
  pile: PILE_STAGE_TALL.w / PILE_STAGE_TALL.h,
  lpm: LPM_STAGE.w / LPM_STAGE.h,
};

const SHOT_W = 39;
const SHOT_H = (SHOT_W * SHOT.h) / SHOT.w;

// The pile sits a little in from the panel's edges, so its ten windows read as
// a heap on a desk instead of a crop of one.
const PILE_SCALE = 0.84;

const PILE_SIZE = {
  "--w": PILE_STAGE.w,
  "--h": PILE_STAGE.h,
  "--tall-w": PILE_STAGE_TALL.w,
  "--tall-h": PILE_STAGE_TALL.h,
} as CSSProperties;

export function PilePanel() {
  const inset = `${((1 - PILE_SCALE) / 2) * 100}%`;
  return (
    <div className="@container">
      <div
        aria-hidden="true"
        className={`${PANEL} h-[calc(var(--h)*1em)] text-[length:calc(100cqw/var(--w))] md:h-[calc(var(--tall-h)*1em)] md:text-[length:calc(100cqw/var(--tall-w))]`}
        style={PILE_SIZE}
      >
        <div
          className="absolute"
          style={{
            left: inset,
            top: inset,
            width: `${PILE_SCALE * 100}%`,
            height: `${PILE_SCALE * 100}%`,
            fontSize: `${PILE_SCALE}em`,
          }}
        >
          {WINDOWS.map((win) => (
            <PileWindowCard key={win.key} win={win} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function LpmPanel() {
  return (
    <div className="@container">
      <div
        aria-hidden="true"
        className={PANEL}
        style={{ height: `${LPM_STAGE.h}em`, fontSize: `calc(100cqw / ${LPM_STAGE.w})` }}
      >
        <div
          className="absolute"
          style={{
            left: `${(LPM_STAGE.w - SHOT_W) / 2}em`,
            top: `${(LPM_STAGE.h - SHOT_H) / 2}em`,
            width: `${SHOT_W}em`,
            height: `${SHOT_H}em`,
          }}
        >
          <LpmShot />
        </div>
      </div>
    </div>
  );
}
