import { LESSON_TOPICS } from "@/app/lessons/_components/lesson-topics";
import { DOCS_PAGES, docsPath } from "@/lib/docs-pages";
import { COMPARE_LABELS, FOOTER_GROUPS } from "@/lib/footer-links";
import { lessonPath, stackPath, VS_BASE_PATH, VS_SLUGS, vsPath } from "@/lib/links";
import { STACKS } from "@/lib/stacks";

export type SitePage = { href: string; title: string; place?: string };

export const SITE_PAGES: SitePage[] = [
  ...DOCS_PAGES.map(({ slug, title }) => ({
    href: docsPath(slug),
    title,
    place: "in the docs",
  })),
  ...FOOTER_GROUPS.flatMap((group) => group.links).map(({ href, label }) => ({
    href,
    title: label,
  })),
  { href: VS_BASE_PATH, title: "How lpm compares" },
  ...VS_SLUGS.map((slug) => ({
    href: vsPath(slug),
    title: `lpm and ${COMPARE_LABELS[slug]}, compared`,
  })),
  ...LESSON_TOPICS.flatMap((topic) => topic.lessons).map(({ lesson, title }) => ({
    href: lessonPath(lesson),
    title,
    place: "a video lesson",
  })),
  ...STACKS.map(({ slug, name }) => ({
    href: stackPath(slug),
    title: name,
    place: "in the supported stacks",
  })),
];
