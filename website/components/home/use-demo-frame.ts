"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react";
import {
  SOURCE,
  type AppMessage,
  type HostMessage,
  type TourStepWire,
} from "./demo-protocol";
import { trackDemo } from "@/lib/analytics";
import type { Tour, TourHandle, TourState, TourStep } from "./tour";

type Args = {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  tour?: Tour;
  // The visitor is looking at the frame, so the tour can play.
  cued: boolean;
  // Some of the frame is on screen. Once none is, a tour under way lands the
  // rest of its steps quietly.
  seen: boolean;
  tourRef?: Ref<TourHandle>;
  onState: (state: TourState) => void;
  // The visitor took the wheel: the frame drops its prompts.
  onInteract: () => void;
  onTurnEnd?: (turn: TurnEnd) => void;
};

export type TurnEnd = Extract<AppMessage, { type: "agent" }>;

// How far the app in the frame has got before it can be shown: its code
// arriving, `fraction` of `total` bytes (null until the first count), then
// `starting` once all of it has arrived and the app is booting.
export type DemoLoad = {
  fraction: number;
  total: number | null;
  starting: boolean;
};

export const NOT_LOADING: DemoLoad = { fraction: 0, total: null, starting: false };

function isAppMessage(data: unknown): data is AppMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { source?: unknown }).source === SOURCE
  );
}

// The copy stays on this side of the frame: the app only plays the steps.
function toWire(step: TourStep): TourStepWire {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { title, body, leadMs, hint, ...wire } = step;
  return wire;
}

// Hands the page's tour to the app in the frame, cues it once the visitor is
// looking, and reports back how far it has got. Returns whether the app has
// booted and can be shown, and how far along that is.
export function useDemoFrame({
  iframeRef,
  tour,
  cued,
  seen,
  tourRef,
  onState,
  onInteract,
  onTurnEnd,
}: Args) {
  const [ready, setReady] = useState(false);
  const [download, setDownload] = useState<Omit<DemoLoad, "starting">>({
    fraction: 0,
    total: null,
  });
  const hooksRef = useRef({ onState, onInteract, onTurnEnd });
  // Read when the app asks for it rather than on every render: a page hands
  // the same tour in for the life of the frame.
  const tourConfigRef = useRef(tour);
  // The tour is cued once. A step run from the list or a click in the window
  // spends it too, so the pointer never takes over from the visitor.
  const armedRef = useRef(false);
  const playingRef = useRef(false);
  // A step clicked while the app is still booting runs as soon as it can.
  const pendingRunRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    hooksRef.current = { onState, onInteract, onTurnEnd };
    tourConfigRef.current = tour;
  });

  const post = useCallback(
    (message: HostMessage) =>
      iframeRef.current?.contentWindow?.postMessage(
        message,
        window.location.origin,
      ),
    [iframeRef],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!isAppMessage(event.data)) return;
      const message = event.data;
      if (message.type === "progress") {
        setDownload({ fraction: message.fraction, total: message.total ?? null });
        return;
      }
      if (message.type === "agent") {
        hooksRef.current.onTurnEnd?.(message);
        return;
      }
      if (message.type === "state") {
        const { stage, playing } = message;
        playingRef.current = playing;
        hooksRef.current.onState({ stage, playing });
        return;
      }
      setReady(true);
      const script = tourConfigRef.current;
      if (!script) return;
      post({ source: SOURCE, type: "tour", steps: script.steps.map(toWire) });
      const pending = pendingRunRef.current;
      pendingRunRef.current = null;
      if (pending !== null) {
        post({ source: SOURCE, type: "run", index: pending });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [iframeRef, post]);

  // The cue plays the tour. Without motion the steps land as they are, with no
  // pointer to follow. Scrolling away mid-tour lands what it was heading for,
  // so the visitor comes back to a finished demo rather than a project half
  // set up.
  useEffect(() => {
    if (!ready || !tourConfigRef.current) return;
    if (cued && !armedRef.current) {
      armedRef.current = true;
      trackDemo("autoplay");
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        post({ source: SOURCE, type: "settle" });
      } else {
        playingRef.current = true;
        post({ source: SOURCE, type: "play" });
      }
    } else if (!seen && playingRef.current) {
      playingRef.current = false;
      post({ source: SOURCE, type: "settle" });
    }
  }, [ready, cued, seen, post]);

  // The app is served from this origin, so the page can listen for a press in
  // its document. Only the visitor's own counts: the tour's clicks are
  // scripted, and focus alone says nothing once the app holds it.
  useEffect(() => {
    const doc = ready ? iframeRef.current?.contentDocument : null;
    if (!doc) return;
    const onPress = (event: PointerEvent) => {
      if (!event.isTrusted) return;
      armedRef.current = true;
      hooksRef.current.onInteract();
      trackDemo("window");
    };
    doc.addEventListener("pointerdown", onPress, true);
    return () => doc.removeEventListener("pointerdown", onPress, true);
  }, [ready, iframeRef]);

  useImperativeHandle(
    tourRef,
    () => ({
      run: (index: number) => {
        hooksRef.current.onInteract();
        armedRef.current = true;
        if (ready) post({ source: SOURCE, type: "run", index });
        else pendingRunRef.current = index;
      },
    }),
    [ready, post],
  );

  return {
    shown: ready,
    load: {
      fraction: download.fraction,
      total: download.total,
      starting: download.fraction >= 1,
    },
  };
}
