import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import {
  AI_AGENTS_PATH,
  BEST_TERMINAL_MAC_PATH,
  FEATURES_PATH,
  GIT_TERMINAL_MAC_PATH,
  MAC_TERMINAL_DEVELOPERS_PATH,
  PROJECT_SIDEBAR_PATH,
  vsPath,
} from "@/lib/links";
import { checkedLabel } from "@/lib/rival-facts";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd } from "@/lib/structured-data";
import Benefits from "./_components/benefits";
import Cta from "./_components/cta";
import Faq from "./_components/faq";
import Features from "./_components/features";
import Hero from "./_components/hero";
import TerminalBasics from "./_components/terminal-basics";
import TerminalReviews from "./_components/terminal-reviews";
import TerminalTable from "./_components/terminal-table";
import WhyMac from "./_components/why-mac";
import Workflows from "./_components/workflows";
import { MAC_TERMINAL_DEMO } from "./_components/demo-tour";

const CHECKED = "2026-12-30";
const TITLE = "Best Terminal for Mac (2027): 8 Free Apps Compared";
const DESCRIPTION =
  "Ghostty, iTerm2, Warp, WezTerm, Kitty, Alacritty, Terminal.app and lpm compared: who each suits, what it costs, and the free Mac terminal that runs projects.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "best terminal for mac",
    "best terminal for macos",
    "best terminal app for mac",
    "best mac terminal 2027",
    "best free terminal for mac",
    "ghostty vs iterm2",
    "iterm2 alternative",
    "native mac terminal",
  ],
  alternates: {
    canonical: BEST_TERMINAL_MAC_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: BEST_TERMINAL_MAC_PATH,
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
    path: BEST_TERMINAL_MAC_PATH,
    about: [
      "best terminal for Mac",
      "free native Mac terminal",
      "Apple silicon terminal app",
      "terminal with split panes and project sidebar",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Best Terminal for Mac", path: BEST_TERMINAL_MAC_PATH },
  ]),
];

export default function BestTerminalForMacPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <TerminalTable />
      <TerminalReviews />
      <ComparisonBasis
        reviewed={checkedLabel(CHECKED)}
        reviewedIso={CHECKED}
        sources={[
          { href: "https://ghostty.org/docs/about", label: "Ghostty" },
          {
            href: "https://ghostty.org/docs/install/release-notes/1-4-0",
            label: "Ghostty 1.4.0",
          },
          {
            href: "https://iterm2.com/features.html",
            label: "iTerm2 features",
          },
          {
            href: "https://iterm2.com/claude-code-integration.html",
            label: "iTerm2 and Claude Code",
          },
          { href: "https://www.warp.dev/pricing", label: "Warp pricing" },
          {
            href: "https://github.com/warpdotdev/warp/discussions/9240",
            label: "Warp's open-source announcement",
          },
          { href: "https://wezterm.org/", label: "WezTerm" },
          {
            href: "https://sw.kovidgoyal.net/kitty/overview/",
            label: "Kitty overview",
          },
          {
            href: "https://sw.kovidgoyal.net/kitty/changelog/",
            label: "Kitty's changelog",
          },
          {
            href: "https://github.com/alacritty/alacritty",
            label: "Alacritty",
          },
          {
            href: "https://support.apple.com/guide/terminal/welcome/mac",
            label: "Terminal User Guide",
          },
          {
            href: "https://code.claude.com/docs/en/terminal-config",
            label: "Claude Code's terminal docs",
          },
          {
            href: "https://github.com/openai/codex/releases/tag/rust-v0.163.0",
            label: "Codex 0.163.0",
          },
          {
            href: "https://www.superlogical.com/rex/changelog",
            label: "Rex's changelog",
          },
          {
            href: "https://cmux.com/docs/getting-started",
            label: "cmux",
          },
        ]}
      />
      <DemoSection {...MAC_TERMINAL_DEMO} />
      <WhyMac />
      <Features />
      <TerminalBasics />
      <Benefits />
      <Workflows />
      <Faq />
      <RelatedPages
        links={[
          {
            href: MAC_TERMINAL_DEVELOPERS_PATH,
            title: "Mac terminal for developers",
            description:
              "Services, logs and agents for the whole stack, inside one native Mac app.",
          },
          {
            href: GIT_TERMINAL_MAC_PATH,
            title: "Git terminal for Mac",
            description:
              "Git work next to live dev-server output, in one window.",
          },
          {
            href: PROJECT_SIDEBAR_PATH,
            title: "Terminal with a project sidebar",
            description:
              "What replaces the tab row: one persistent row per project, holding its terminals and running state.",
          },
          {
            href: vsPath("iterm2"),
            title: "lpm vs iTerm2",
            description:
              "Side by side with the Mac terminal you already have open — including where iTerm2 still wins.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code and Codex",
            description:
              "Claude Code and Codex status, needs-you alerts and plan limits at a glance.",
          },
          {
            href: FEATURES_PATH,
            title: "Every lpm feature",
            description:
              "Every lpm feature, area by area.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
