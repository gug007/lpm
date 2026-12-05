import { useState } from "react";
import { configuredHotkeyCombos } from "../hotkeys";
import { captureShortcut } from "../shortcutRecord";
import { useSettingsStore } from "../store/settings";
import { saveWorkStatuses, useWorkStatusesStore } from "../store/workStatuses";
import { setWorkStatusShortcut, withWorkStatusShortcuts } from "../workStatusShortcuts";
import { useEventListener } from "./useEventListener";

const isPlainDelete = (e: KeyboardEvent) =>
  (e.key === "Backspace" || e.key === "Delete") && !e.metaKey && !e.altKey && !e.ctrlKey && !e.shiftKey;

/** Records the keys of one Status row at a time: `toggle` starts or stops
 *  listening on a status key, Esc stops, a plain ⌫ takes the status's keys
 *  away, and a chord lpm or another status already holds only says so. Listens
 *  on window in the capture phase, so the press never reaches the menu or lpm's
 *  own shortcuts. */
export function useWorkStatusShortcutRecorder() {
  const hotkeys = useSettingsStore((s) => s.hotkeys);
  const shortcuts = useWorkStatusesStore((s) => s.shortcuts);
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const stop = () => {
    setRecordingKey(null);
    setHint(null);
  };
  const save = (key: string, combo: string | null) => {
    void saveWorkStatuses({ shortcuts: setWorkStatusShortcut(shortcuts ?? {}, key, combo) });
    stop();
  };

  useEventListener(
    "keydown",
    (event) => {
      if (!recordingKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") return stop();
      if (isPlainDelete(event)) return save(recordingKey, null);
      const reserved = withWorkStatusShortcuts(configuredHotkeyCombos(hotkeys), shortcuts, recordingKey);
      const result = captureShortcut(event, reserved);
      if (result.kind === "ignore") return;
      if (result.kind === "hint") return setHint(result.text);
      save(recordingKey, result.canonical);
    },
    window,
    recordingKey !== null,
    true,
  );

  return {
    recordingKey,
    // What the listening row says: the last refusal, else how to answer.
    prompt: hint ?? (shortcuts?.[recordingKey ?? ""] ? "Press keys · ⌫ removes" : "Press keys…"),
    toggle: (key: string) => {
      setHint(null);
      setRecordingKey((current) => (current === key ? null : key));
    },
  };
}
