import type { ReplyMedia } from "./types";

/** `media` as this window reaches it. */
export const resolveMedia = (media: ReplyMedia, resolve: (path: string) => string): ReplyMedia => ({
  ...media,
  path: resolve(media.path),
  ...(media.poster ? { poster: resolve(media.poster) } : {}),
});

// What a reply shows of the files its pieces name, each once, as it was last
// written, and read from where this window reaches them: what lpm made shows large under its words, the
// rest (a screenshot the agent took) small after it.
export function replyMedia(
  media: ReplyMedia[],
  resolve: (path: string) => string,
): { made: ReplyMedia[]; named: ReplyMedia[] } {
  const byPath = new Map<string, ReplyMedia>();
  for (const m of media) {
    const had = byPath.get(m.path);
    if (!had || (m.version ?? 0) > (had.version ?? 0)) byPath.set(m.path, m);
  }
  const all = [...byPath.values()].map((m) => resolveMedia(m, resolve));
  return { made: all.filter((m) => m.made), named: all.filter((m) => !m.made) };
}

// The shape a picture keeps before it loads; a square while its size is unknown.
export function aspectOf(media: ReplyMedia, fallback = 1): number {
  return media.width && media.height ? media.width / media.height : fallback;
}
