import { APP_DESCRIPTION, FEATURE_LIST, OPERATING_SYSTEMS } from "./app-facts";
import { DOCS_PAGES, docsPath, markdownPathOf } from "./docs-pages";
import { COMPARE_LABELS, FOOTER_GROUPS } from "./footer-links";
import {
  CHANGELOG_PATH,
  CODE_SIGNING_PATH,
  DOCS_PATH,
  DOWNLOAD_PATH,
  FEATURES_PATH,
  LESSONS_PATH,
  MOBILE_PATH,
  RELEASES_URL,
  REPO_URL,
  SECURITY_PATH,
  SITE_URL,
  STACKS_PATH,
  stackPath,
  STATS_PATH,
  VS_BASE_PATH,
  VS_SLUGS,
  vsPath,
} from "./links";
import { servicesSummary, STACKS } from "./stacks";

const url = (path: string) => `${SITE_URL}${path}`;

const LLMS_FULL_PATH = "/llms-full.txt";

const item = (title: string, href: string, note?: string) =>
  `- [${title}](${href})${note ? `: ${note}` : ""}`;

// What lpm is: the top of /llms.txt, and of /llms-full.txt above the docs.
export function llmsIntro(): string[] {
  return [
    "# lpm",
    "",
    `> ${APP_DESCRIPTION}`,
    "",
    'lpm keeps each project\'s services, actions and terminals in a YAML config. Agents can operate it through the `lpm` CLI and configure it with the lpm skills; see "Ask your agent" below.',
    "",
    `- Runs on: ${OPERATING_SYSTEMS}`,
    `- License: MIT, free with no paid tier. Source: ${REPO_URL}`,
    `- Download: ${url(DOWNLOAD_PATH)} or ${RELEASES_URL}`,
    "",
    "What it does:",
    "",
    ...FEATURE_LIST.map((feature) => `- ${feature}`),
  ];
}

// The site as an index for coding agents (https://llmstxt.org): what lpm is,
// then every docs page, guide and comparison, built from the same lists the
// docs sidebar and the footer render.
export function buildLlmsTxt(): string {
  const guides = FOOTER_GROUPS.filter((group) => group.guides).flatMap(
    (group) => group.links,
  );
  return [
    ...llmsIntro(),
    "",
    "## Docs",
    "",
    `Every docs page is also plain Markdown at its address plus .md, and ${url(LLMS_FULL_PATH)} has all of them in one file.`,
    "",
    item(
      "Docs overview",
      url(DOCS_PATH),
      `install lpm, learn the app, then configure it yourself or ask your agent to. Markdown: ${url(markdownPathOf(DOCS_PATH))}`,
    ),
    ...DOCS_PAGES.map((page) =>
      item(
        page.title,
        url(docsPath(page.slug)),
        `${page.description} Markdown: ${url(markdownPathOf(docsPath(page.slug)))}`,
      ),
    ),
    "",
    "## Guides",
    "",
    ...guides.map((link) => item(link.label, url(link.href))),
    "",
    "## Stacks",
    "",
    item("Every stack lpm detects", url(STACKS_PATH), "the services, folders and ports lpm writes when you add a project"),
    ...STACKS.map((stack) => item(stack.metaTitle, url(stackPath(stack.slug)), servicesSummary(stack))),
    "",
    "## Comparisons",
    "",
    item("lpm compared with other tools", url(VS_BASE_PATH)),
    ...VS_SLUGS.map((slug) =>
      item(`lpm vs ${COMPARE_LABELS[slug]}`, url(vsPath(slug))),
    ),
    "",
    "## Optional",
    "",
    item("All features", url(FEATURES_PATH), "everything lpm does, on one page"),
    item("Lessons", url(LESSONS_PATH), "short videos recorded in the app, grouped by topic"),
    item("Phone companion", url(MOBILE_PATH), "lpm Link for iPhone and Android, for driving lpm from a phone"),
    item("Changelog", url(CHANGELOG_PATH), "notes for every release, newest first"),
    item("Download stats", url(STATS_PATH)),
    item("Security", url(SECURITY_PATH), "signing, notarization and checksums"),
    item("Code signing policy", url(CODE_SIGNING_PATH), "who signs the Windows installer and who approves a release"),
    "",
  ].join("\n");
}
