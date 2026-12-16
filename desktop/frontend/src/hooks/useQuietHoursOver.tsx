import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { toast } from "../notifications/toast";

interface QuietHoursOver {
  title?: string;
  lines?: string[];
}

/** Quiet hours ended with this window in front, where macOS draws no banner:
 *  what they held shows here instead, until it's closed. */
export function useQuietHoursOver(): void {
  useEffect(
    () =>
      EventsOn("quiet-hours-over", ({ title, lines = [] }: QuietHoursOver) => {
        if (!title) return;
        toast.info(title, {
          description: lines.map((line, i) => <div key={i}>{line}</div>),
          duration: Infinity,
        });
      }),
    [],
  );
}
