import type { Metadata } from "next";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import {
  AI_AGENTS_PATH,
  BEST_AGENT_APPS_PATH,
  CONDUCTOR_ALTERNATIVES_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  VS_BASE_PATH,
  vsPath,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import { checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { APP_SOURCES } from "./_components/app-sources";
import { APPS_CHECKED } from "./_components/apps-data";
import AtAGlance from "./_components/at-a-glance";
import BuiltIns from "./_components/built-ins";
import { FAQ } from "./_components/faq-data";
import Picks from "./_components/picks";
import WhichApp from "./_components/which-app";

const TITLE = "Best Apps to Run Multiple Coding Agents (2027)";
const DESCRIPTION =
  "Ten apps for running several Claude Code or Codex agents, compared: which show who needs you, which run on Windows or Linux, and which have a phone app.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "best app to run multiple claude code agents",
    "apps to run multiple coding agents",
    "manage multiple ai coding agents",
    "claude code agent manager",
    "ai coding agent manager app",
    "app that shows which agent needs input",
    "claude code and codex in one app",
    "coding agent dashboard",
    "herdr vs claude squad",
    "orca vs t3 code",
  ],
  alternates: {
    canonical: BEST_AGENT_APPS_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: BEST_AGENT_APPS_PATH,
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
    path: BEST_AGENT_APPS_PATH,
    about: [
      "apps to run multiple coding agents",
      "managing several Claude Code and Codex agents",
      "Git worktrees for AI agents",
      "coding agent notifications",
    ],
    dateModified: APPS_CHECKED,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    {
      name: "Best apps to run multiple coding agents",
      path: BEST_AGENT_APPS_PATH,
    },
  ]),
];

export default function BestAgentAppsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="Coding agent apps · 2027"
        title="The best apps to run multiple coding agents, and which one fits you"
        description="Once you have three Claude Code or Codex sessions open, it gets hard to tell which one is working and which one is waiting for you. These ten apps put them in one place."
        verdictLine="lpm is ours. We read the facts about the other nine on their own sites, docs and repositories."
        jumps={[
          { href: "#built-in", label: "Already built in" },
          { href: "#at-a-glance", label: "Side by side" },
          { href: "#picks", label: "What each is best for" },
        ]}
        downloadSource="agent-apps-hero"
      />
      <WhichApp />
      <BuiltIns />
      <AtAGlance />
      <Picks />
      <ComparisonBasis
        reviewed={checkedLabel(APPS_CHECKED)}
        reviewedIso={APPS_CHECKED}
        sources={APP_SOURCES}
        lpmNote="Where an app's site says nothing about something, we say that rather than guess."
      />
      <Faq title="Running several agents, answered" items={FAQ} />
      <RelatedPages
        links={[
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "How to do it in lpm: tabs, project copies or a worktree for each agent.",
          },
          {
            href: CONDUCTOR_ALTERNATIVES_PATH,
            title: "Conductor alternatives",
            description:
              "Leaving Conductor? Ten apps to move to, and how your setup carries over to lpm.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "What a terminal needs when agents run in it all day, and how the usual ones compare.",
          },
          {
            href: WORKTREE_AGENTS_PATH,
            title: "Git worktrees for AI agents",
            description:
              "Why two agents shouldn't share one folder, and what a new worktree leaves out.",
          },
          {
            href: vsPath("t3-code"),
            title: "lpm vs T3 Code",
            description:
              "Agents in chat threads, or in their own terminals next to your dev servers.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm on your phone",
            description:
              "Get told when an agent needs you, and answer it from an iPhone, iPad or Android phone.",
          },
        ]}
      />
      <Cta
        title="See every agent, and which one needs you."
        description="Free under MIT for macOS, with Windows and Linux in beta. Add a project, start its services, and open Claude Code or Codex as many times as you need."
        downloadSource="agent-apps-cta"
      />
    </>
  );
}
