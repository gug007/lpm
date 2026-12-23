"use client";

import { useRef, type ReactNode, type Ref } from "react";
import { DemoHintPill } from "./demo-hint-pill";
import { WINDOW_FRAME } from "./demo-window";
import type { Tour, TourHandle, TourState } from "./tour";
import { useDemoFrame, type DemoLoad, type TurnEnd } from "./use-demo-frame";
import { useOnScreen } from "./use-on-screen";
import { useScrolled } from "./use-scrolled";
import { useHintExpiry, useTourHint } from "./use-tour-hint";

// How far down the page a visitor scrolls to say they're reading on, and the
// demo in the first screen may start.
const SCROLL_CUE_PX = 48;

type Props = {
  height: string;
  // Opens the sample workspace and plays this tour on it. Without one the
  // frame opens an empty workspace, like a fresh install.
  tour?: Tour;
  // The step list beside the frame reads the tour's progress through onTour
  // and runs steps through tourRef.
  tourRef?: Ref<TourHandle>;
  onTour?: (state: TourState) => void;
  // What covers the frame until the app inside it has booted, given how far
  // along that is.
  placeholder?: (load: DemoLoad) => ReactNode;
  // Takes over the window while the app carries on underneath.
  cover?: ReactNode;
  onTurnEnd?: (turn: TurnEnd) => void;
};

function appUrl(tour?: Tour) {
  if (!tour) return "/demo-app/index.html";
  const omit = tour.omitProjects?.length
    ? `&omit=${tour.omitProjects.join(",")}`
    : "";
  const working = tour.working ? `&working=${tour.working}` : "";
  return `/demo-app/index.html?seed=sample${omit}${working}`;
}

// The desktop app's own UI, built from desktop/frontend against an in-memory
// backend (see scripts/build-demo-app.mjs), so it never drifts from the app.
export function DemoFrame({
  height,
  tour,
  tourRef,
  onTour,
  placeholder,
  cover,
  onTurnEnd,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onScreen = useOnScreen(frameRef);
  // A cover takes the window over, so the tour waits behind it.
  const seen = onScreen.seen && !cover;
  const parked = onScreen.parked && !cover;
  const scrolled = useScrolled(SCROLL_CUE_PX);
  const pill = useTourHint(tour);
  const { shown, load } = useDemoFrame({
    iframeRef,
    tour,
    // The visitor is looking: the window is in view and they have scrolled
    // toward it, or they arrived with most of it on screen already.
    cued: seen && (scrolled || parked),
    seen,
    tourRef,
    onTurnEnd,
    onState: (next) => {
      onTour?.(next);
      pill.advance(next.stage);
    },
    onInteract: pill.hide,
  });
  useHintExpiry(pill, shown && parked);

  return (
    <div
      ref={frameRef}
      data-on-dark
      className={`relative ${WINDOW_FRAME}`}
      style={{ height }}
    >
      <iframe
        ref={iframeRef}
        src={appUrl(tour)}
        title="lpm, running in your browser"
        className="block h-full w-full border-0"
      />
      {!shown && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#1a1a1a]">
          {placeholder?.(load) ?? (
            <span aria-hidden="true" className="text-[13px] text-[#919191]">
              Loading demo…
            </span>
          )}
        </div>
      )}
      {pill.hint.text && (
        <DemoHintPill
          hint={pill.hint.text}
          hidden={!shown || !parked || !pill.visible}
        />
      )}
      {cover && <div className="absolute inset-0 z-40">{cover}</div>}
    </div>
  );
}
