import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { showQuietHoursOver, type QuietHoursOver } from "../quietHoursOver";

/** Quiet hours ended with this window in front, where macOS draws no banner:
 *  what they held shows here instead. */
export function useQuietHoursOver(): void {
  useEffect(() => EventsOn("quiet-hours-over", (held: QuietHoursOver) => showQuietHoursOver(held)), []);
}
