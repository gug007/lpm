import type { Metadata } from "next";
import { RelatedPages } from "@/components/related-pages";
import {
  AI_AGENTS_PATH,
  CLAUDE_ACCOUNTS_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  STATUSLINE_GENERATOR_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
} from "@/lib/links";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  jsonLdString,
  webPageJsonLd,
  youtubeLessonJsonLd,
} from "@/lib/structured-data";
import Comparison from "./_components/comparison";
import Cta from "./_components/cta";
import FactsChecked from "./_components/facts-checked";
import Faq from "./_components/faq";
import { FAQ_ITEMS } from "./_components/faq-data";
import Hero from "./_components/hero";
import Lesson from "./_components/lesson";
import LimitsSection from "./_components/limits-section";
import MidCta from "./_components/mid-cta";
import NumbersFlow from "./_components/numbers-flow";
import ResetSection from "./_components/reset-section";
import StatsSection from "./_components/stats-section";
import UsageLeft from "./_components/usage-left";

const TITLE = "Claude Code & Codex Usage Monitor: Tokens & Limits Left";
const DESCRIPTION =
  "How much Claude Code or Codex usage is left? Run /usage or /status, or watch it live in a free app: 5-hour and weekly limits with pace, tokens by project.";
const SHARE_TITLE = "How much Claude Code and Codex usage do you have left?";
const SHARE_DESCRIPTION =
  "Live 5-hour and weekly meters with a pace verdict, tokens by project and session, and a reminder or prompt when your limit resets. Free and open source.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "Claude Code usage monitor",
    "Claude Code token usage monitor",
    "Claude Code usage tracker",
    "Codex usage tracker",
    "Claude and Codex usage tracker",
    "check Claude Code usage left",
    "Claude Code usage limit",
    "Claude token limit",
    "Claude Code token usage",
    "Claude Code token usage report",
    "Codex token usage",
    "Codex token usage by model",
    "Claude Code /usage",
    "Codex /status",
    "Claude Code 5-hour limit",
    "Claude Code weekly limit",
    "Codex usage limit",
    "Claude Code token usage by project",
    "Claude Code cost tracker",
    "ccusage alternative",
  ],
  alternates: {
    canonical: TOKEN_USAGE_PATH,
  },
  openGraph: {
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    type: "website",
    url: TOKEN_USAGE_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
  },
};

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: TOKEN_USAGE_PATH,
    about: [
      "Claude Code usage monitor",
      "how much Claude Code usage is left",
      "Claude Code usage tracker",
      "Codex usage tracker",
      "Claude Code token usage",
      "Codex token usage",
      "Claude Code 5-hour and weekly limits",
      "Codex rate limits",
      "token usage by project",
      "sending a prompt when a usage limit resets",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Claude Code & Codex Usage Monitor", path: TOKEN_USAGE_PATH },
  ]),
  faqJsonLd(FAQ_ITEMS),
  youtubeLessonJsonLd("claude-code-cost-per-answer"),
];

export default function ClaudeCodeCodexTokenUsagePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <UsageLeft />
      <LimitsSection />
      <ResetSection />
      <MidCta />
      <StatsSection />
      <Lesson />
      <NumbersFlow />
      <Comparison />
      <FactsChecked />
      <Faq />
      <RelatedPages
        links={[
          {
            href: STATUSLINE_PATH,
            title: "Usage in your Claude Code or Codex statusline",
            description:
              "Put 5-hour and weekly usage, context left and session cost under Claude Code, or pick Codex's limit fields.",
          },
          {
            href: CLAUDE_ACCOUNTS_PATH,
            title: "Multiple Claude Code accounts",
            description:
              "Pin work and personal Claude accounts to separate projects, each with its own limits card.",
          },
          {
            href: STATUSLINE_GENERATOR_PATH,
            title: "Claude Code statusline generator",
            description:
              "Pick what to show, copy the script, and see your limits under every Claude Code session.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Parallel agents draw on the same plan. Fan one task out to project copies and keep the best result.",
          },
          {
            href: MOBILE_PATH,
            title: "Usage and Stats on your phone",
            description:
              "Check limits and token totals from lpm Link on your phone, straight from your computer.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code and Codex",
            description:
              "Run both agents next to your dev servers, with live status, notifications and a prompt composer.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
