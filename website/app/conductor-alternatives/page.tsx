import type { Metadata } from "next";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import {
  BEST_AGENT_APPS_PATH,
  CONDUCTOR_ALTERNATIVES_PATH,
  PARALLEL_PATH,
  VS_BASE_PATH,
  vsPath,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import { checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import {
  ALTERNATIVE_SOURCES,
  ALTERNATIVES_CHECKED,
} from "./_components/alternatives-data";
import AtAGlance from "./_components/at-a-glance";
import { FAQ } from "./_components/faq-data";
import FromConductor from "./_components/from-conductor";
import Picks from "./_components/picks";
import WhySwitch from "./_components/why-switch";

const TITLE = "10 Conductor Alternatives for Coding Agents (2027)";
const DESCRIPTION =
  "Conductor runs only on a Mac. Pane, T3 Code, Paseo, Orca, Paradev, lpm and four more compared on platforms, price, license, phone apps and dev servers.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "conductor alternatives",
    "conductor alternative",
    "conductor.build alternative",
    "conductor alternative windows",
    "conductor alternative linux",
    "open source conductor alternative",
    "pane vs conductor",
    "t3 code vs conductor",
    "paseo vs conductor",
  ],
  alternates: {
    canonical: CONDUCTOR_ALTERNATIVES_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: CONDUCTOR_ALTERNATIVES_PATH,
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
    path: CONDUCTOR_ALTERNATIVES_PATH,
    about: [
      "Conductor alternatives",
      "parallel coding agents",
      "Git worktrees for AI agents",
      "Claude Code and Codex on Windows and Linux",
    ],
    dateModified: ALTERNATIVES_CHECKED,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "Conductor alternatives", path: CONDUCTOR_ALTERNATIVES_PATH },
  ]),
];

export default function ConductorAlternativesPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="Conductor alternatives · 2027"
        title="The best Conductor alternatives for running coding agents in parallel"
        description="Ten apps that, like Conductor, run Claude Code, Codex and other agents side by side. Most of them also run on Windows and Linux, all of them are open source, and several come with a free phone app."
        verdictLine="lpm is ours. We checked every fact about the other nine on their own sites and repositories."
        jumps={[
          { href: "#picks", label: "The ten alternatives" },
          { href: "#at-a-glance", label: "Side by side" },
        ]}
        downloadSource="conductor-alts-hero"
      />
      <WhySwitch />
      <Picks />
      <AtAGlance />
      <ComparisonBasis
        reviewed={checkedLabel(ALTERNATIVES_CHECKED)}
        reviewedIso={ALTERNATIVES_CHECKED}
        sources={ALTERNATIVE_SOURCES}
        lpmNote="Where a tool's site says nothing about something, we say that rather than guess."
      />
      <FromConductor />
      <Faq title="Conductor alternatives, answered" items={FAQ} />
      <RelatedPages
        links={[
          {
            href: vsPath("conductor"),
            title: "lpm vs Conductor",
            description:
              "The two side by side, row by row, including the three places Conductor is ahead.",
          },
          {
            href: BEST_AGENT_APPS_PATH,
            title: "Best apps to run multiple agents",
            description:
              "Not coming from Conductor? Ten apps by situation, and what Claude Code and Codex do without one.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Several agents on one repo at once, each in a copy of its own.",
          },
          {
            href: WORKTREE_AGENTS_PATH,
            title: "Git worktrees for AI agents",
            description:
              "Why each agent needs its own checkout, and what has to come along with it.",
          },
          {
            href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
            title: "lpm on Windows",
            description:
              "Services, agents and worktrees on Windows 11, in beta.",
          },
          {
            href: vsPath("t3-code"),
            title: "lpm vs T3 Code",
            description:
              "The free chat app from the list above, compared with lpm row by row.",
          },
        ]}
      />
      <Cta
        title="Try the alternative that starts your dev servers too."
        description="Free under MIT for macOS, with Windows and Linux in beta. Add a repo, start its services, and open Claude Code or Codex in a worktree made for it."
        downloadSource="conductor-alts-cta"
      />
    </>
  );
}
