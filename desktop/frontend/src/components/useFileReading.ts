import { useCallback, useEffect, useMemo, useState } from "react";
import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { getSettings, useSettingsStore } from "../store/settings";
import { useTTSStore } from "../store/tts";
import { closeVoiceOffer, useVoiceOffer } from "../store/voiceOffer";
import { fileSource } from "../tts/fileReading";
import { markReading } from "../tts/markReading";
import { pageSpeech, wordFrom, type PageSpeech } from "../tts/pageSpeech";
import { READ_CHORD } from "../tts/readChord";
import { sectionsOf, type ReadingSection } from "../tts/readingSections";
import type { PageReader } from "./pageReader";

export interface FileReading {
  source: string;
  reading: boolean;
  /** Where the page being read scrolls; null while the file shows another way. */
  page: HTMLElement | null;
  /** The headings of the text being read. */
  sections: readonly ReadingSection[];
  toggle: () => void;
}

function selectedOn(page: HTMLElement): Range | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !page.contains(selection.anchorNode)) return null;
  return selection.getRangeAt(0);
}

// Reads the file the viewer shows aloud, from its rendered page. It goes on
// while the file shows another way, and ends when the viewer closes or moves on
// to another file. Null where it can't be read: Read aloud is off, or the page
// has nothing rendered to read.
export function useFileReading(
  absPath: string,
  inFront: boolean,
): { reading: FileReading | null; reader: PageReader | null } {
  const enabled = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const source = fileSource(absPath);
  const reading = useTTSStore((s) => s.source === source && s.status !== "idle");
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [sections, setSections] = useState<readonly ReadingSection[]>([]);

  // What's being read stays as it was when the file changes under it, so a place
  // picked on the changed page starts a reading of the new text.
  const readFrom = useCallback(
    (speech: PageSpeech, start: number) => {
      const tts = useTTSStore.getState();
      if (tts.source === source && tts.status !== "idle" && tts.text === speech.text) return tts.readFrom(start);
      setSections(sectionsOf(speech));
      void tts.read(speech, source, null, start);
    },
    [source],
  );

  useEffect(() => {
    if (!reading || !page) return;
    return markReading(page, page, source, (speech, word) => readFrom(speech, word.start));
  }, [reading, page, source, readFrom]);

  useEffect(
    () => () => {
      if (useTTSStore.getState().source === source) useTTSStore.getState().stopReading();
      if (useVoiceOffer.getState().pending?.source === source) closeVoiceOffer();
    },
    [source],
  );

  const start = () => {
    if (page) readFrom(pageSpeech(page), 0);
  };
  const available = reading || (enabled && page !== null);

  // In front of the app, so the chat behind it never starts to read instead.
  // What's selected on the page is where it reads from.
  useKeyboardShortcut(
    READ_CHORD,
    (e) => {
      e.stopPropagation();
      if (!page || !getSettings().experimentalTTS) return;
      const selected = selectedOn(page);
      if (reading && !selected) return;
      const speech = pageSpeech(page);
      const word = selected && wordFrom(speech, selected);
      if (word || !reading) readFrom(speech, word?.start ?? 0);
    },
    available && inFront,
    true,
  );

  const reader = useMemo<PageReader | null>(
    () =>
      enabled
        ? {
            pageRef: setPage,
            reading,
            readFromHeading: (heading) => {
              if (!page) return;
              const speech = pageSpeech(page);
              const place = document.createRange();
              place.selectNodeContents(heading);
              const word = wordFrom(speech, place);
              if (word) readFrom(speech, word.start);
            },
          }
        : null,
    [enabled, reading, page, readFrom],
  );

  return {
    reading: available
      ? { source, reading, page, sections, toggle: reading ? useTTSStore.getState().stopReading : start }
      : null,
    reader,
  };
}
