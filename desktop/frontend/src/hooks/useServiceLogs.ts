import { useEffect, useRef, useState } from "react";
import {
  GetServiceLogs,
  StartLogStreaming,
  StopLogStreaming,
  UnwatchServiceLogs,
  WatchServiceLogs,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { IS_MIRROR_WINDOW } from "../mirror";
import { peerSlugOf } from "../peer/markers";
import { watchConnectedPeers } from "../peer/route";

const LOG_VIEWER = IS_MIRROR_WINDOW ? "mirror" : "main";
const POLL_MS = 1000;
const RETRY_MS = 5000;
const LINES = 1000;

interface LogUpdate {
  project: string;
  pane: number;
  content: string;
}

// A paired computer from before it pushed logs has no such command.
function tooOldToPush(err: unknown): boolean {
  const text = String(err);
  return text.includes("watch_service_logs") && /not found|unknown/i.test(text);
}

/** Each service pane's recent output, kept live only while the project is on
 *  screen. This computer's projects and a paired computer's alike push a pane
 *  when it changes; a paired computer too old to push is asked every second. */
export function useServiceLogs(projectName: string, services: readonly unknown[], visible: boolean): string[] {
  const [outputs, setOutputs] = useState<string[]>([]);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const control = useRef<{ resume: () => void; pause: () => void } | null>(null);
  const shownBefore = useRef(visible);

  useEffect(() => {
    const serviceCount = services.length;
    setOutputs(new Array(serviceCount).fill(""));
    if (serviceCount === 0) return;

    const slug = peerSlugOf(projectName);
    const start = slug ? WatchServiceLogs : StartLogStreaming;
    const stop = slug ? UnwatchServiceLogs : StopLogStreaming;
    const paused = () => document.hidden || !visibleRef.current;
    let polling = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let polled: string[] = [];
    let disposed = false;
    let connected = true;

    const offUpdates = EventsOn("log-update", (update: LogUpdate) => {
      if (update?.project !== projectName) return;
      setOutputs((prev) => {
        if (update.pane < 0 || update.pane >= prev.length || prev[update.pane] === update.content) return prev;
        const next = [...prev];
        next[update.pane] = update.content;
        return next;
      });
    });

    const poll = async () => {
      const results = await Promise.all(
        Array.from({ length: serviceCount }, (_, i) =>
          GetServiceLogs(projectName, i, LINES).catch(() => "(no output)"),
        ),
      );
      if (disposed || results.every((r, i) => r === polled[i])) return;
      polled = results;
      setOutputs(results);
    };
    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };
    const stopRetrying = () => {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
    };

    const resume = () => {
      stopRetrying();
      if (polling) {
        if (!pollTimer) {
          void poll();
          pollTimer = setInterval(() => void poll(), POLL_MS);
        }
        return;
      }
      start(projectName, LOG_VIEWER).catch((err) => {
        if (!slug || disposed) return;
        polling = tooOldToPush(err);
        if (paused()) return;
        if (polling) resume();
        else if (connected) retryTimer ??= setTimeout(resume, RETRY_MS);
      });
    };
    const pause = () => {
      stopRetrying();
      if (polling) stopPolling();
      else stop(projectName, LOG_VIEWER).catch(() => {});
    };
    control.current = { resume, pause };

    const onVisibility = () => (paused() ? pause() : resume());
    document.addEventListener("visibilitychange", onVisibility);
    // A paired computer's watch ends with its connection: ask again once back,
    // when it may have been updated too.
    const offPeers = slug
      ? watchConnectedPeers((peers) => {
          const now = peers.some((p) => p.slug === slug);
          const back = now && !connected;
          connected = now;
          if (!back) return;
          stopPolling();
          polling = false;
          if (!paused()) resume();
        })
      : () => {};
    if (!paused()) resume();

    return () => {
      disposed = true;
      control.current = null;
      if (typeof offUpdates === "function") offUpdates();
      offPeers();
      document.removeEventListener("visibilitychange", onVisibility);
      pause();
    };
  }, [projectName, services]);

  useEffect(() => {
    if (shownBefore.current === visible) return;
    shownBefore.current = visible;
    if (visible) control.current?.resume();
    else control.current?.pause();
  }, [visible]);

  return outputs;
}
