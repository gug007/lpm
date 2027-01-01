import type { PageSpeech } from "./pageSpeech";

/** A file's part under one heading, the smaller headings in it included. */
export interface ReadingSection {
  name: string;
  /** Where it starts and ends in the spoken text. */
  start: number;
  end: number;
  level: number;
}

const HEADING = "h1, h2, h3, h4, h5, h6";
const BEFORE_HEADINGS = "Introduction";
// More, or shorter ones, would be slivers in the player's track.
const MAX_IN_TRACK = 12;
const SHORTEST_IN_TRACK = 0.02;

/** The headings a file is read under, and what comes before the first one. */
export function sectionsOf(speech: PageSpeech): ReadingSection[] {
  const found: Omit<ReadingSection, "end">[] = [];
  let heading: Element | null = null;
  for (const { start, from } of speech.words) {
    const now: Element | null = from[0].parentElement?.closest(HEADING) ?? null;
    if (now && now !== heading) {
      found.push({ name: (now.textContent ?? "").trim(), start, level: Number(now.tagName[1]) });
    } else if (found.length === 0) {
      found.push({ name: BEFORE_HEADINGS, start, level: 0 });
    }
    heading = now;
  }
  // It's no heading the others could be under.
  if (found.length > 1 && found[0].level === 0) found[0].level = found[1].level;
  return found.map((section, i) => ({
    ...section,
    end: found.slice(i + 1).find((s) => s.level <= section.level)?.start ?? speech.text.length,
  }));
}

/** The sections the track is cut at: all that are long enough to see, or the top levels that fit. */
export function trackSections(
  sections: readonly ReadingSection[],
  length: number,
  max = MAX_IN_TRACK,
): readonly ReadingSection[] {
  for (let deepest = 6; deepest > 0; deepest--) {
    const kept: ReadingSection[] = [];
    for (const section of sections) {
      const last = kept[kept.length - 1];
      if (!last || (section.level <= deepest && section.start - last.start >= length * SHORTEST_IN_TRACK)) {
        kept.push(section);
      }
    }
    if (kept.length <= max) return kept;
  }
  return sections.slice(0, 1);
}
