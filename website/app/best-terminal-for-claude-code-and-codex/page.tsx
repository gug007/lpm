import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import {
  AI_AGENTS_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CONNECT_AGENTS_PATH,
  COPY_TEXT_PATH,
  PARALLEL_PATH,
  SKILLS_PATH,
  TOKEN_USAGE_PATH,
} from "@/lib/links";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
  youtubeLessonJsonLd,
} from "@/lib/structured-data";
import Alerts from "./_components/alerts";
import Benefits from "./_components/benefits";
import Comparison from "./_components/comparison";
import Cta from "./_components/cta";
import Faq from "./_components/faq";
import Features from "./_components/features";
import Hero from "./_components/hero";
import Lesson from "./_components/lesson";
import NotificationsLesson from "./_components/notifications-lesson";
import RunCommandsLesson from "./_components/run-commands-lesson";
import WhyParallel from "./_components/why-parallel";
import Workflows from "./_components/workflows";
import { AGENTS_DEMO } from "./_components/demo-tour";

const TITLE = "Best Terminal for Claude Code and Codex (2026)";
const DESCRIPTION =
  "The best terminal for Claude Code and Codex: live status per agent, a chime or notification when one needs you, plan limits, and your dev servers beside them.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "best terminal for claude code",
    "best terminal for codex",
    "claude code terminal",
    "codex terminal",
    "claude code notifications",
    "claude code mac app",
  ],
  alternates: {
    canonical: AI_AGENTS_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: AI_AGENTS_PATH,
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
    path: AI_AGENTS_PATH,
    about: [
      "best terminal for Claude Code",
      "best terminal for Codex",
      "Claude Code and Codex status alerts",
      "Claude Code and Codex usage limits",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    {
      name: "Best Terminal for Claude Code and Codex",
      path: AI_AGENTS_PATH,
    },
  ]),
  youtubeLessonJsonLd("run-any-ai-coding-agent"),
  youtubeLessonJsonLd("run-agent-commands-in-one-click"),
  youtubeLessonJsonLd("project-notifications"),
];

export default function BestTerminalForClaudeCodeAndCodexPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <DemoSection {...AGENTS_DEMO} />
      <Lesson />
      <WhyParallel />
      <Features />
      <Alerts />
      <NotificationsLesson />
      <Benefits />
      <Workflows />
      <RunCommandsLesson />
      <Comparison />
      <Faq />
      <RelatedPages
        links={[
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Send one prompt to several copies of your project and keep the best answer.",
          },
          {
            href: CONNECT_AGENTS_PATH,
            title: "Let agents drive lpm",
            description:
              "Give Claude Code and Codex a CLI to start services, read logs, and wait for a server before running tests.",
          },
          {
            href: COPY_TEXT_PATH,
            title: "Copy text from Claude Code & Codex",
            description:
              "Why pasted answers come out broken, and how to copy one with its paragraphs and tables intact.",
          },
          {
            href: SKILLS_PATH,
            title: "Claude Code & Codex skills",
            description:
              "Browse the skills, MCP servers and hooks a folder loads for Claude Code and Codex, and draft new skills in a form.",
          },
          {
            href: TOKEN_USAGE_PATH,
            title: "Claude Code & Codex token usage",
            description:
              "Tokens, estimated spend, cache hits, and sessions per project in one local dashboard.",
          },
          {
            href: CLAUDE_ACCOUNTS_PATH,
            title: "Multiple Claude Code accounts",
            description:
              "Pin a Claude account to each project, so work and personal run side by side, each signed in once.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
