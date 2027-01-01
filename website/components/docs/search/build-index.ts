import { LESSON_TOPICS } from "@/app/lessons/_components/lesson-topics";
import { SEARCH_ENTRIES } from "@/app/features/_components/search-index";
import { DOCS_PAGES, docsPath, type DocsPage } from "@/lib/docs-pages";
import { FOOTER_GROUPS } from "@/lib/footer-links";
import { FEATURES_PATH, lessonPath } from "@/lib/links";
import shortcuts from "@/lib/shortcuts-reference.json";
import { youtubeLesson } from "@/lib/youtube-lessons";
import { DOCS_CONTENT } from "../docs-content";
import type { ShortcutEntry } from "../shortcut-rows";
import type { DocsEntry } from "./docs-entry";
import { EXTRA_WORDS } from "./extra-words";
import { GUIDE_NOTES } from "./guide-notes";
import { pageSections } from "./page-sections";
import { siteEntries } from "./site-entries";
import { CHANGEABLE_SHORTCUTS } from "../shortcuts-copy";

async function docsEntries(page: DocsPage): Promise<DocsEntry[]> {
  const href = docsPath(page.slug);
  const [opening, ...sections] = await pageSections(DOCS_CONTENT[page.slug]);
  return [
    {
      href,
      kind: "docs",
      title: page.title,
      meta: "Docs",
      text: `${page.description} ${opening.text}`.trim(),
    },
    ...sections.map(({ id, title, text }): DocsEntry => ({
      href: `${href}#${id}`,
      kind: "docs",
      title,
      meta: page.title,
      text,
    })),
  ];
}

function shortcutText({ macos, windows }: ShortcutEntry): string {
  const row = macos ?? windows;
  if (!row) return "";
  const pc = windows && windows.keys !== row.keys ? ` (${windows.keys})` : "";
  return `${row.label} ${row.keys}${pc}`;
}

// The shortcuts page draws its tables in the browser, so their rows come from
// the list it draws them from.
function shortcutEntries(): DocsEntry[] {
  const groups = [
    ...shortcuts.groups,
    { ...CHANGEABLE_SHORTCUTS, shortcuts: shortcuts.changeable },
  ];
  return groups.map((group) => ({
    href: `${docsPath("shortcuts")}#${group.id}`,
    kind: "docs",
    title: group.title,
    meta: "Keyboard shortcuts",
    text: (group.shortcuts as ShortcutEntry[]).map(shortcutText).join(" · "),
  }));
}

function guideEntries(): DocsEntry[] {
  return FOOTER_GROUPS.filter((group) => group.guides)
    .flatMap((group) => group.links)
    .map(({ href, label }) => {
      const text = GUIDE_NOTES[href];
      if (!text) throw new Error(`${href} has no note in components/docs/search/guide-notes.ts`);
      return { href, kind: "guide", title: label, meta: "Guide", text };
    });
}

const lessonEntries = (): DocsEntry[] =>
  LESSON_TOPICS.flatMap((topic) => topic.lessons).map(({ lesson, title }) => ({
    href: lessonPath(lesson),
    kind: "lesson",
    title,
    meta: "Video",
    text: youtubeLesson(lesson).description,
  }));

const featureEntries = (): DocsEntry[] =>
  SEARCH_ENTRIES.map(({ id, title, body }) => ({
    href: `${FEATURES_PATH}#${id}`,
    kind: "feature",
    title,
    meta: "Feature",
    text: body,
  }));

export async function buildDocsIndex(): Promise<DocsEntry[]> {
  const pages = await Promise.all(DOCS_PAGES.map(docsEntries));
  const answers = [
    ...pages.flat(),
    ...shortcutEntries(),
    ...guideEntries(),
    ...siteEntries(),
  ];
  for (const [href, words] of Object.entries(EXTRA_WORDS)) {
    const entry = answers.find((candidate) => candidate.href === href);
    if (!entry) throw new Error(`${href} in components/docs/search/extra-words.ts is gone`);
    entry.words = words;
  }
  return [...answers, ...lessonEntries(), ...featureEntries()];
}
