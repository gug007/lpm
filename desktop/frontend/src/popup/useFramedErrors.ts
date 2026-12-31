import { useCallback, useEffect, useRef, type RefObject } from "react";
import { ForgetPageErrors, FramedPageErrors } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { usePageErrorCounts } from "../store/pageErrors";
import { CLEAR_FRAMED, framedReport } from "./pageOrigin";

/** Keeps the errors a framed mini app's page reports, as the app keeps those of
 *  a page in a webview. Answers whether a message was such a report. */
export function useFramedErrors(
  frame: RefObject<HTMLIFrameElement | null>,
  on: boolean,
  onErrorsId: ((id: string | null) => void) | undefined,
) {
  const idRef = useRef("");

  useEffect(() => {
    if (!on) return;
    const id = `popup-tab-${crypto.randomUUID().replace(/-/g, "")}`;
    idRef.current = id;
    onErrorsId?.(id);
    const stop = EventsOn("browser-errors-changed", (p?: { id: string; count: number }) => {
      if (p?.id === id && p.count === 0) frame.current?.contentWindow?.postMessage(CLEAR_FRAMED, "*");
    });
    return () => {
      stop();
      onErrorsId?.(null);
      usePageErrorCounts.getState().setCount(id, 0);
      void ForgetPageErrors(id).catch(() => {});
    };
  }, [frame, on, onErrorsId]);

  return useCallback((message: unknown): boolean => {
    const report = framedReport(message);
    if (report === null) return false;
    if (idRef.current) void FramedPageErrors(idRef.current, report).catch(() => {});
    return true;
  }, []);
}
