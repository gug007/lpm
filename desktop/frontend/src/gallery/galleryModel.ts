import { basename } from "../path";

type GalleryKind = "image" | "video";
export type GalleryKindFilter = "all" | GalleryKind;

export interface GalleryChapter {
  /** Seconds into the video. */
  at: number;
  title: string;
}

// Which chapter `seconds` is in.
export const chapterAt = (chapters: { at: number }[], seconds: number) =>
  chapters.reduce((at, c, i) => (c.at <= seconds ? i : at), 0);

// One image or video an agent made. `at` is in unix seconds; `project` is
// empty for a video no request from lpm explains.
export interface GalleryItem {
  kind: GalleryKind;
  path: string;
  at: number;
  title: string;
  prompt: string;
  project: string;
  agent: string;
  model: string;
  cents: number;
  bytes: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  poster: string | null;
  captions: string | null;
  chapters: GalleryChapter[];
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const optNum = (v: unknown): number | null => (typeof v === "number" && v > 0 ? v : null);
const optStr = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export function parseGalleryItems(raw: unknown): GalleryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): GalleryItem[] => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const kind = o.kind === "image" || o.kind === "video" ? o.kind : null;
    const path = str(o.path);
    if (!kind || !path) return [];
    const chapters = Array.isArray(o.chapters)
      ? o.chapters.flatMap((c) => {
          const ch = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
          const title = str(ch.title);
          return title ? [{ at: num(ch.at), title }] : [];
        })
      : [];
    return [
      {
        kind,
        path,
        at: num(o.at),
        title: str(o.title),
        prompt: str(o.prompt),
        project: str(o.project),
        agent: str(o.agent),
        model: str(o.model),
        cents: num(o.cents),
        bytes: num(o.bytes),
        width: optNum(o.width),
        height: optNum(o.height),
        duration: optNum(o.duration),
        poster: optStr(o.poster),
        captions: optStr(o.captions),
        chapters,
      },
    ];
  });
}

export function newestFirst(items: GalleryItem[]): GalleryItem[] {
  return [...items].sort((a, b) => b.at - a.at);
}

// What a tile and the viewer call the item: a video by its title, an image by
// its file.
export function itemLabel(item: GalleryItem): string {
  return item.kind === "video" && item.title ? item.title : basename(item.path);
}

// The picture that stands for the item: an image itself, a video's thumbnail.
export function thumbPath(item: GalleryItem): string | null {
  return item.kind === "image" ? item.path : item.poster;
}

// Width over height, kept within what a justified row can lay out.
export function itemAspect(item: GalleryItem, measured?: number): number {
  const known = item.width && item.height ? item.width / item.height : null;
  const ratio = measured ?? known ?? (item.kind === "video" ? 16 / 9 : 1);
  return Math.min(2.4, Math.max(0.5, ratio));
}

export function inProject<T extends { project: string }>(items: T[], project: string | null): T[] {
  return project === null ? items : items.filter((i) => i.project === project);
}

export function ofKind(items: GalleryItem[], kind: GalleryKindFilter): GalleryItem[] {
  return kind === "all" ? items : items.filter((i) => i.kind === kind);
}

// Search reads prompts, titles, file names and the project's name as shown, for
// every word asked, in any order and wherever each one is.
export function matchesGallery(item: GalleryItem, query: string, projectName: (name: string) => string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [item.prompt, item.title, basename(item.path), item.project ? projectName(item.project) : ""]
    .join("\n")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

export function kindCounts(items: GalleryItem[]): Record<GalleryKindFilter, number> {
  const images = items.filter((i) => i.kind === "image").length;
  return { all: items.length, image: images, video: items.length - images };
}

// The projects that made something, most first.
export function projectCounts(items: GalleryItem[]): { project: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) if (item.project) counts.set(item.project, (counts.get(item.project) ?? 0) + 1);
  return [...counts].map(([project, count]) => ({ project, count })).sort((a, b) => b.count - a.count);
}

export interface GallerySection {
  key: string;
  title: string;
  items: GalleryItem[];
}

function dayStart(d: Date, back = 0): number {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
  return c.getTime();
}

const MONTH = new Intl.DateTimeFormat(undefined, { month: "long" });
const MONTH_YEAR = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

// Today, Yesterday, the rest of this week, last week, then by month. Weeks
// start on Monday.
export function sectionOf(at: number, now: Date): { key: string; title: string } {
  const t = at * 1000;
  if (t >= dayStart(now)) return { key: "today", title: "Today" };
  if (t >= dayStart(now, 1)) return { key: "yesterday", title: "Yesterday" };
  const sinceMonday = (now.getDay() + 6) % 7;
  if (t >= dayStart(now, sinceMonday)) return { key: "week", title: "Earlier this week" };
  if (t >= dayStart(now, sinceMonday + 7)) return { key: "last-week", title: "Last week" };
  const d = new Date(t);
  return {
    key: `${d.getFullYear()}-${d.getMonth()}`,
    title: (d.getFullYear() === now.getFullYear() ? MONTH : MONTH_YEAR).format(d),
  };
}

// `items` newest first, in runs that share a section.
export function gallerySections(items: GalleryItem[], now: Date): GallerySection[] {
  const sections: GallerySection[] = [];
  for (const item of items) {
    const { key, title } = sectionOf(item.at, now);
    const last = sections[sections.length - 1];
    if (last?.key === key) last.items.push(item);
    else sections.push({ key, title, items: [item] });
  }
  return sections;
}

const FRESH_SECS = 180;

// What a read turned up that the last one didn't, made just now: an older
// file that only now appears (a paired computer connecting, say) isn't news.
export function freshItems(known: ReadonlySet<string>, items: GalleryItem[], now: number): GalleryItem[] {
  return newestFirst(items.filter((i) => !known.has(i.path) && now - i.at <= FRESH_SECS));
}

/** What moving it to the Trash takes along, for a tooltip. */
export const trashHint = (item: GalleryItem) =>
  item.kind === "video" ? "Moves the video’s folder, with its captions and chapters" : undefined;
