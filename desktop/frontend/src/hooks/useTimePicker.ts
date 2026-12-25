import { useMemo, useRef, useState } from "react";
import { TIME_FIELD_ID } from "../components/SendLaterTimeField";
import { MIN_DELAY, buildScale } from "../sendLater/timeline";
import { useNow } from "./useNow";
import type { TypedTimeField } from "./useTypedTime";

/** A moment picked on the line from now to tomorrow morning, or on the calendar
 *  for one further out. */
export function useTimePicker(initialAt: () => number) {
  const now = useNow(true, 30_000);
  const scale = useMemo(() => buildScale(now), [now]);
  const earliest = now + MIN_DELAY;
  const [value, setValue] = useState(initialAt);
  // The earliest moment when the time was picked: one that was far enough ahead
  // then ("5m") stays good while the picker is open.
  const [floor, setFloor] = useState(earliest);
  const [preview, setPreview] = useState<number | null>(null);
  const [panel, setPanel] = useState<"line" | "date">(() => (value > scale.end ? "date" : "line"));
  const rootRef = useRef<HTMLDivElement>(null);
  const focusOn = (selector: string) => rootRef.current?.querySelector<HTMLElement>(selector)?.focus();

  return {
    now,
    scale,
    earliest,
    value,
    floor,
    shown: preview ?? value,
    setPreview,
    panel,
    setPanel,
    rootRef,
    focusLine: () => focusOn("[role=slider], #send-later-date"),
    focusField: () => focusOn(`#${TIME_FIELD_ID}`),
    settle: (at: number) => {
      setValue(at);
      setFloor(earliest);
    },
    /** Whether the time picked, or the one being typed, is still far enough ahead. */
    isReady: (typed: TypedTimeField) =>
      typed.seen === null ? value >= floor && value > now : typed.seen >= earliest,
  };
}
