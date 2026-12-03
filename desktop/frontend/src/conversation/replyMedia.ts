import type { ReplyMedia } from "./types";

// What a reply shows of the files its pieces name, each once and read from
// where this window reaches them: what lpm made shows large under its words, the
// rest (a screenshot the agent took) small after it.
export function replyMedia(
  media: ReplyMedia[],
  resolve: (path: string) => string,
): { made: ReplyMedia[]; named: ReplyMedia[] } {
  const seen = new Set<string>();
  const all: ReplyMedia[] = [];
  for (const m of media) {
    if (seen.has(m.path)) continue;
    seen.add(m.path);
    all.push({ ...m, path: resolve(m.path), ...(m.poster ? { poster: resolve(m.poster) } : {}) });
  }
  return { made: all.filter((m) => m.made), named: all.filter((m) => !m.made) };
}

// The shape a picture keeps before it loads; a square while its size is unknown.
export function aspectOf(media: ReplyMedia, fallback = 1): number {
  return media.width && media.height ? media.width / media.height : fallback;
}
