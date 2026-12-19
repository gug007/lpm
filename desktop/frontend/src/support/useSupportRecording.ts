import { useCallback, useEffect, useRef, useState } from "react";
import {
  SaveSupportAttachment,
  StartSupportRecording,
  StopSupportRecording,
  SupportRecordingAvailable,
  SupportRecordingFrame,
} from "../../bridge/commands";
import { steppedAside } from "./supportAside";
import type { SupportAttachment } from "./supportChatStore";
import {
  clickedWhat,
  recordingLabel,
  recordingTimeline,
  RECORDING_LIMIT_MS,
  type RecordedClick,
} from "./supportRecording";

/** Marks the recording's own controls, whose clicks aren't part of it. */
export const RECORDING_CONTROLS = "data-support-recording";
const FRAME_AFTER_MS = 500;
const MOST_FRAMES = 20;

let available: Promise<boolean> | null = null;

// Records lpm while the user shows the bug, for up to a minute: the video, and
// after each click a picture of the window and what was clicked, which the
// agent reads. `state` is set from the moment the support window steps aside;
// `since` once the recording runs.
export function useSupportRecording() {
  const [can, setCan] = useState(false);
  const [state, setState] = useState<{ since: number | null } | null>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    let gone = false;
    available ??= SupportRecordingAvailable().then(Boolean, () => false);
    void available.then((yes) => !gone && setCan(yes));
    return () => {
      gone = true;
    };
  }, []);

  const record = useCallback(async (): Promise<SupportAttachment | null> => {
    setState({ since: null });
    const clicks: RecordedClick[] = [];
    const frames: Promise<void>[] = [];
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || e.target.closest(`[${RECORDING_CONTROLS}]`)) return;
      const click: RecordedClick = { at: Date.now() - began, what: clickedWhat(e.target) };
      clicks.push(click);
      if (frames.length >= MOST_FRAMES) return;
      const later = new Promise((wait) => setTimeout(wait, FRAME_AFTER_MS));
      frames.push(
        later.then(() => SupportRecordingFrame()).then(
          (frame: string) => void (click.frame = frame),
          () => {},
        ),
      );
    };
    let began = 0;
    try {
      await steppedAside();
      await StartSupportRecording(RECORDING_LIMIT_MS);
      began = Date.now();
      const start: Promise<string | undefined> = SupportRecordingFrame().catch(() => undefined);
      document.addEventListener("pointerdown", onDown, true);
      setState({ since: began });
      await new Promise<void>((done) => {
        const limit = setTimeout(done, RECORDING_LIMIT_MS);
        stop.current = () => {
          clearTimeout(limit);
          done();
        };
      });
      const length = Date.now() - began;
      document.removeEventListener("pointerdown", onDown, true);
      await Promise.all(frames);
      const first = await start;
      const video: string = await StopSupportRecording();
      const path: string = await SaveSupportAttachment(
        "screen-recording.txt",
        recordingTimeline(video, length, first, clicks),
      );
      return { id: crypto.randomUUID(), kind: "recording", label: recordingLabel(length, clicks.length), path };
    } finally {
      document.removeEventListener("pointerdown", onDown, true);
      stop.current = () => {};
      setState(null);
    }
  }, []);

  return { can, recording: state, record, stop: () => stop.current() };
}
