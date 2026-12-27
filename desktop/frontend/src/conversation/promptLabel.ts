import { queryTokens } from "../palette/match";
import { promptPreview } from "../sendLater/preview";
import { readVideoRequest } from "../videoRequest";

const LENGTH = 240;

// A prompt's own words on one line, without the lines it quotes.
function said(text: string): string {
  const own = text
    .split("\n")
    .filter((line) => !/^\s*>/.test(line))
    .join(" ");
  return promptPreview(own.trim() ? own : text, LENGTH);
}

/** A prompt on one line; for a video asked for, what it's about. */
export function promptLabel(text: string): { label: string; video: boolean } {
  const video = readVideoRequest(text);
  if (!video) return { label: said(text), video: false };
  return { label: video.about ? said(video.about) : "Video", video: true };
}

/** The prompts holding every word of `query`, in their order. */
export function promptsWith<T extends { item: { text: string } }>(prompts: T[], query: string): T[] {
  const words = queryTokens(query);
  if (words.length === 0) return prompts;
  return prompts.filter(({ item }) => {
    const text = item.text.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
