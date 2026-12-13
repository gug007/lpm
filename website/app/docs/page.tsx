import type { Metadata } from "next";
import { RelatedPages, type RelatedLink } from "@/components/related-pages";
import { Cta } from "@/components/config/cta";
import { DocsOverview } from "@/components/docs/docs-overview";
import { DocsShell } from "@/components/docs/docs-shell";
import { LegacyAnchorRedirect } from "@/components/docs/legacy-anchor-redirect";
import { markdownPathOf } from "@/lib/docs-pages";
import {
  AUTOMATIONS_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CONNECT_AGENTS_PATH,
  DOCS_PATH,
  SKILLS_PATH,
  SSH_TERMINAL_MAC_PATH,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
  youtubeLessonJsonLd,
} from "@/lib/structured-data";

const TITLE = "lpm Docs — Install, Configure Projects, and Ask Your AI Agent";
const DESCRIPTION =
  "Install lpm, learn the app (agents, copies, review, automations, other computers and the phone app), then configure projects yourself or ask Claude Code or Codex to.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: {
    canonical: DOCS_PATH,
    types: { "text/markdown": markdownPathOf(DOCS_PATH) },
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: DOCS_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: DOCS_PATH,
    about: [
      "lpm docs",
      "install lpm",
      "configure lpm with Claude Code and Codex",
      ".lpm.yml",
      "service detection",
      "dev server profiles",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Docs", path: DOCS_PATH },
  ]),
  youtubeLessonJsonLd("dynamic-action-labels"),
];

const RELATED: RelatedLink[] = [
  {
    href: CONNECT_AGENTS_PATH,
    title: "Let agents run your dev environment",
    description:
      "The same Agent tools let Claude Code and Codex start services, read logs, and duplicate projects.",
  },
  {
    href: AUTOMATIONS_PATH,
    title: "Scheduled automations",
    description:
      "Run an agent or a command on a schedule, or when something happens: the jobs you may see in a config file.",
  },
  {
    href: CLAUDE_ACCOUNTS_PATH,
    title: "Multiple Claude Code accounts",
    description:
      "Pin a Claude login to each project — the claudeAccount key, set from the project form.",
  },
  {
    href: SSH_TERMINAL_MAC_PATH,
    title: "SSH projects",
    description:
      "Run a remote machine's services, actions, and terminals from the same sidebar.",
  },
  {
    href: WORKTREE_AGENTS_PATH,
    title: "Git worktrees for AI agents",
    description:
      "Give each agent its own copy of a project that inherits this config.",
  },
  {
    href: SKILLS_PATH,
    title: "Your own Claude Code and Codex skills",
    description:
      "Create and edit agent skills in lpm, with AI drafting the SKILL.md for you.",
  },
];

export default function DocsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <LegacyAnchorRedirect />
      <DocsShell current="">
        <DocsOverview />
      </DocsShell>
      <RelatedPages links={RELATED} />
      <Cta />
    </>
  );
}
