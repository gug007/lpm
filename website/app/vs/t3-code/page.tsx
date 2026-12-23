import type { Metadata } from "next";
import Link from "next/link";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import { QuickAnswer } from "@/components/vs/quick-answer";
import type { VerdictCard } from "@/components/vs/verdict-cards";
import { WhenToPick } from "@/components/vs/when-to-pick";
import {
  CHAT_VIEW_PATH,
  CONDUCTOR_ALTERNATIVES_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  VS_BASE_PATH,
  WORKTREE_AGENTS_PATH,
  vsPath,
} from "@/lib/links";
import { T3_CODE_FACTS, checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { T3_CODE_DEMO } from "./_components/demo-tour";
import { FAQ_ITEMS } from "./_components/faq-items";
import Matrix from "./_components/matrix";
import TwoWindows from "./_components/two-windows";

const PATH = vsPath("t3-code");

const TITLE = "T3 Code Alternative: lpm vs T3 Code Compared";
const DESCRIPTION =
  "T3 Code puts Claude Code and Codex in chat threads. lpm runs them in their own terminal, adds a chat view, and starts your dev servers. Both are free.";

const LINK =
  "underline underline-offset-2 hover:text-gray-900 dark:hover:text-white";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "t3 code alternative",
    "t3 code alternatives",
    "t3 code vs lpm",
    "t3 code vs conductor",
    "t3 code vs orca",
    "t3code",
    "claude code desktop app",
    "codex desktop app alternative",
    "claude code gui",
  ],
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const VERDICT_CARDS: [VerdictCard, VerdictCard, VerdictCard] = [
  {
    label: "T3 Code",
    title: "Agents as a chat app",
    body: "Threads that look the same for every agent, on your desktop, in a browser and on your phone.",
  },
  {
    label: "lpm",
    title: "Agents as they are",
    body: "The real CLI in a tab, a chat view one key away, and the project's servers in the tabs next to it.",
  },
  {
    label: "Either",
    title: "Free, and on your computer",
    body: "Both are MIT, both use the subscriptions you have, and both run on macOS, Windows and Linux.",
  },
];

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    about: [
      "T3 Code alternatives",
      "desktop apps for Claude Code and Codex",
      "chat interfaces for coding agents",
      "running agents beside dev servers",
    ],
    dateModified: T3_CODE_FACTS.checked,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "T3 Code", path: PATH },
  ]),
];

export default function LpmVsT3CodePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="lpm vs T3 Code"
        title="A T3 Code alternative that keeps the agent's own terminal."
        description="T3 Code gives every agent the same chat window. lpm runs Claude Code and Codex as they are, shows them as a chat when you ask, and starts the servers they need."
        verdictLine="Pick by what you want on screen: a conversation, or the terminal with a conversation behind it."
        jumpHref="#matrix"
        jumpLabel="Compare them row by row"
        downloadSource="vs-t3-code-hero"
        verdict={VERDICT_CARDS}
      />

      <ComparisonBasis
        reviewed={checkedLabel(T3_CODE_FACTS.checked)}
        reviewedIso={T3_CODE_FACTS.checked}
        sources={T3_CODE_FACTS.sources}
        lpmNote="T3 Code releases often, so check its docs before you decide on one detail."
      />

      <QuickAnswer question="How is lpm different from T3 Code?">
        <p>
          T3 Code is a chat app for coding agents. You write in a thread, it
          runs the agent for you, and you can carry on from a browser or a
          phone. lpm starts from the project: its dev servers, its terminals,
          and a tab for each agent running in it.
        </p>
        <p>
          That shows in small things. When you ask Claude Code in lpm to fix a
          page, the page is already up on its port, because Start brought the
          servers up with it. If you&apos;d rather read than watch a terminal,{" "}
          <Link href={CHAT_VIEW_PATH} className={LINK}>
            the chat view
          </Link>{" "}
          shows the same session with a button to copy each answer.
        </p>
        <p>
          Both can give each agent its own worktree, show you the diff and open
          the pull request. Both cost nothing. You could try them on the same
          repo this afternoon and keep the one that suits you.
        </p>
      </QuickAnswer>

      <TwoWindows />

      <DemoSection {...T3_CODE_DEMO} />

      <Matrix />

      <WhenToPick
        title="When each one is the better choice"
        lpm={{
          name: "lpm",
          headline: "You want your app running next to the agent.",
          points: [
            "The project has a frontend, an API and a worker, and you start them many times a day.",
            "You like Claude Code's or Codex's own terminal and want every command it has.",
            "You want a copy that includes work you haven't committed yet.",
            "You keep work and personal Claude accounts on different projects.",
          ],
        }}
        competitor={{
          name: "T3 Code",
          headline: "You'd rather not look at a terminal at all.",
          points: [
            "You want one design for every agent, with threads you can group, snooze and settle.",
            "You want to use it from a browser on a computer you can't install things on.",
            "You want to write multi-step workflows in TypeScript.",
            "Your projects have no servers to start, or just one.",
          ],
        }}
      />

      <Faq title="T3 Code and lpm: your questions" items={FAQ_ITEMS} />

      <RelatedPages
        links={[
          {
            href: CONDUCTOR_ALTERNATIVES_PATH,
            title: "Conductor alternatives",
            description:
              "Ten apps for running agents side by side, T3 Code and lpm among them.",
          },
          {
            href: vsPath("conductor"),
            title: "lpm vs Conductor",
            description: "The Mac app many people try before T3 Code.",
          },
          {
            href: CHAT_VIEW_PATH,
            title: "Claude Code & Codex terminal UI",
            description:
              "What the chat view shows: each step on one line, with its diff a click away.",
          },
          {
            href: WORKTREE_AGENTS_PATH,
            title: "Git worktrees for AI agents",
            description: "What a worktree leaves out, and how to bring it along.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description: "Send one prompt to several copies and keep the best.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm on your phone",
            description: "The chat, the servers and the terminals, in a free app.",
          },
        ]}
      />

      <Cta
        title="See your agents and your app in one window."
        description="Download lpm, add a project and open Claude Code or Codex in it. It's free, and your subscription stays the way it is."
        downloadSource="vs-t3-code-cta"
      />
    </>
  );
}
