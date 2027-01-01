import type { Metadata } from "next";
import { metadata as changelog } from "@/app/changelog/page";
import { metadata as privacy } from "@/app/privacy/page";
import { metadata as stacksIndex } from "@/app/stacks/page";
import { metadata as terms } from "@/app/terms/page";
import { metadata as cmux } from "@/app/vs/cmux/page";
import { metadata as conductor } from "@/app/vs/conductor/page";
import { metadata as ghostty } from "@/app/vs/ghostty/page";
import { metadata as iterm2 } from "@/app/vs/iterm2/page";
import { metadata as comparisons } from "@/app/vs/page";
import { metadata as t3Code } from "@/app/vs/t3-code/page";
import { metadata as tmux } from "@/app/vs/tmux/page";
import { metadata as warp } from "@/app/vs/warp/page";
import { COMPARE_LINKS } from "@/lib/footer-links";
import {
  CHANGELOG_PATH,
  PRIVACY_PATH,
  stackPath,
  STACKS_PATH,
  TERMS_PATH,
  VS_BASE_PATH,
  vsPath,
} from "@/lib/links";
import { plainText, STACKS } from "@/lib/stacks";
import type { DocsEntry } from "./docs-entry";

const COMPARISONS: Record<string, Metadata> = {
  [vsPath("tmux")]: tmux,
  [vsPath("cmux")]: cmux,
  [vsPath("conductor")]: conductor,
  [vsPath("iterm2")]: iterm2,
  [vsPath("warp")]: warp,
  [vsPath("ghostty")]: ghostty,
  [vsPath("t3-code")]: t3Code,
  [VS_BASE_PATH]: comparisons,
};

function said(href: string, text: string | null | undefined): string {
  if (!text) {
    throw new Error(`${href} has no search text; see components/docs/search/site-entries.ts`);
  }
  return text;
}

const comparisonEntries = (): DocsEntry[] =>
  COMPARE_LINKS.map(({ href, label }) => ({
    href,
    kind: "page",
    title: label,
    meta: "Comparison",
    text: said(href, COMPARISONS[href]?.description),
  }));

const stackEntries = (): DocsEntry[] => [
  {
    href: STACKS_PATH,
    kind: "page",
    title: "Supported stacks",
    meta: "Stack",
    text: said(STACKS_PATH, stacksIndex.description),
  },
  ...STACKS.map(({ slug, name, description }): DocsEntry => ({
    href: stackPath(slug),
    kind: "page",
    title: name,
    meta: "Stack",
    text: said(stackPath(slug), plainText(description)),
  })),
];

const pageEntries = (): DocsEntry[] =>
  [
    { href: CHANGELOG_PATH, title: "Changelog", page: changelog },
    { href: PRIVACY_PATH, title: "Privacy", page: privacy },
    { href: TERMS_PATH, title: "Terms", page: terms },
  ].map(({ href, title, page }) => ({
    href,
    kind: "page",
    title,
    meta: "Page",
    text: said(href, page.description),
  }));

// The site's pages outside the docs and the guides, under the names the footer
// gives them, with what each page says it is about.
export const siteEntries = (): DocsEntry[] => [
  ...comparisonEntries(),
  ...stackEntries(),
  ...pageEntries(),
];
