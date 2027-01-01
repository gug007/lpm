import type { Metadata } from "next";
import Link from "next/link";
import { DemoSection } from "@/components/home/demo";
import { MUTED_LINK } from "@/components/prose";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import { QuickAnswer } from "@/components/vs/quick-answer";
import type { VerdictCard } from "@/components/vs/verdict-cards";
import { WhenToPick } from "@/components/vs/when-to-pick";
import {
  BEST_TERMINAL_MAC_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  PARALLEL_PATH,
  PROJECT_SIDEBAR_PATH,
  VS_BASE_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  vsPath,
} from "@/lib/links";
import { GHOSTTY_FACTS, checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { GHOSTTY_DEMO } from "./_components/demo-tour";
import { FAQ_ITEMS } from "./_components/faq-items";
import Matrix from "./_components/matrix";
import OnWindows from "./_components/on-windows";

const PATH = vsPath("ghostty");

const TITLE = "Ghostty Alternatives for Windows, Mac & Linux";
const DESCRIPTION =
  "Ghostty has no Windows version yet. What to use there today, and what lpm adds on any system: dev servers started together and a tab for every AI agent.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "ghostty alternative",
    "ghostty alternatives",
    "ghostty windows",
    "ghostty for windows",
    "ghostty alternative windows",
    "ghostty alternative linux",
    "ghostty vs lpm",
    "ghostty claude code",
    "ghostty restore tabs",
    "ghostty vs warp vs iterm2",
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
    label: "Ghostty",
    title: "For typing",
    body: "Quick, native and well made, with settings you may never need to touch. macOS and Linux only for now.",
  },
  {
    label: "lpm",
    title: "For running things",
    body: "Your servers start together, agents say when they need you, and it works on Windows as well.",
  },
  {
    label: "Both",
    title: "A Mac with the two",
    body: "lpm borrows Ghostty's font and colors, and opens a Ghostty window in any project's folder.",
  },
];

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    about: [
      "Ghostty alternatives",
      "Ghostty on Windows",
      "terminals for macOS, Windows and Linux",
      "running Claude Code and Codex sessions",
    ],
    dateModified: GHOSTTY_FACTS.checked,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "Ghostty", path: PATH },
  ]),
];

export default function LpmVsGhosttyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="lpm vs Ghostty"
        title="A Ghostty alternative for Windows, Mac and Linux."
        description="Ghostty isn't on Windows yet, and on any system it leaves your project to you. lpm runs on all three, starts the project's servers, and tells you which agent is waiting."
        verdictLine="On a Mac or Linux, Ghostty is the better terminal. Many people will want lpm beside it, not instead of it."
        jumps={[
          { href: "#windows", label: "On Windows" },
          { href: "#matrix", label: "Row by row" },
        ]}
        downloadSource="vs-ghostty-hero"
        verdict={VERDICT_CARDS}
      />

      <ComparisonBasis
        reviewed={checkedLabel(GHOSTTY_FACTS.checked)}
        reviewedIso={GHOSTTY_FACTS.checked}
        sources={GHOSTTY_FACTS.sources}
      />

      <QuickAnswer question="Is there a Ghostty for Windows?">
        <p>
          No. Ghostty runs on macOS and Linux, and Windows is planned with no
          date given. On a PC, Windows Terminal, WezTerm and Alacritty are the
          nearest terminals.{" "}
          <a href="#windows" className={MUTED_LINK}>
            A line on each is below
          </a>
          .
        </p>
        <p>
          lpm also runs on{" "}
          <Link href={WINDOWS_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
            Windows 11
          </Link>{" "}
          and{" "}
          <Link href={LINUX_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
            64-bit Linux
          </Link>
          , both in beta, but it&apos;s a different kind of app. Ghostty gives
          you a window to type in. lpm gives you a list of your projects. Press
          Start on one and its web server, API and worker come up, each in a
          tab with its port. Claude Code or Codex opens in the next tab.
        </p>
        <p>
          So the choice depends on what slows you down. If it&apos;s the
          terminal, get a better terminal. If it&apos;s everything you have to
          start and watch inside it, that&apos;s the part lpm does.
        </p>
      </QuickAnswer>

      <OnWindows />

      <Matrix />

      <DemoSection {...GHOSTTY_DEMO} />

      <WhenToPick
        title="Ghostty, lpm, or one of each"
        description="Both are free, so trying them costs only the time to install."
        lpm={{
          name: "lpm",
          headline: "Your morning starts with six commands in six tabs.",
          points: [
            "Your computer runs Windows.",
            "You work on more than one repo in a day, and each has its own servers.",
            "You run several Claude Code or Codex sessions and lose track of them.",
            "You'd like to check on them from your phone.",
          ],
        }}
        competitor={{
          name: "Ghostty",
          headline: "You want a terminal that's fast and stays out of the way.",
          points: [
            "How text looks and how quickly it scrolls matter to you.",
            "You use Neovim, tmux or other full-screen programs most of the day.",
            "You like keeping your setup in one text file.",
            "You run one or two things at a time, and typing them is no trouble.",
          ],
        }}
      />

      <Faq title="Ghostty and lpm: what people ask" items={FAQ_ITEMS} />

      <RelatedPages
        links={[
          {
            href: vsPath("warp"),
            title: "lpm vs Warp",
            description:
              "The terminal at the other end: AI, blocks and a paid plan if you want one.",
          },
          {
            href: vsPath("cmux"),
            title: "lpm vs cmux",
            description:
              "A Mac terminal for agents, built on Ghostty's own rendering library.",
          },
          {
            href: BEST_TERMINAL_MAC_PATH,
            title: "Best terminal for Mac",
            description: "Where Ghostty lands among eight free Mac terminals.",
          },
          {
            href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
            title: "lpm on Windows",
            description: "What you need first, and how WSL projects work.",
          },
          {
            href: PROJECT_SIDEBAR_PATH,
            title: "Terminal with a project sidebar",
            description:
              "Every repo in one list, with what's running and who's waiting.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description: "Several agents on one repo without the mix-ups.",
          },
        ]}
      />

      <Cta
        title="Keep the terminal you like."
        description="Let lpm start the servers and watch the agents. It's free, and it opens Ghostty for you when you want it."
        downloadSource="vs-ghostty-cta"
      />
    </>
  );
}
