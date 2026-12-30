import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { OsCta } from "@/components/os-terminal/os-cta";
import { OsFeatures } from "@/components/os-terminal/os-features";
import { OsHero } from "@/components/os-terminal/os-hero";
import { OsInstall } from "@/components/os-terminal/os-install";
import { OsNotes } from "@/components/os-terminal/os-notes";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { Faq } from "@/components/vs/faq";
import {
  AI_AGENTS_PATH,
  BEST_AGENT_APPS_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  PARALLEL_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  vsPath,
} from "@/lib/links";
import { checkedLabel } from "@/lib/rival-facts";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd } from "@/lib/structured-data";
import AtAGlance from "./_components/at-a-glance";
import { FEATURES, NOTES } from "./_components/content";
import { WINDOWS_DEMO } from "./_components/demo-tour";
import { FAQ } from "./_components/faq-data";
import Picks from "./_components/picks";
import { TERMINAL_SOURCES } from "./_components/sources";
import { TERMINALS_CHECKED } from "./_components/terminals-data";
import WhichTerminal from "./_components/which-terminal";
import WindowsTerminalSetup from "./_components/windows-terminal-setup";

const TITLE = "Best Terminal for Claude Code on Windows (2027)";
const DESCRIPTION =
  "Nine Windows terminals and apps for Claude Code and Codex, compared: which show who needs you, which suit WSL or ARM, and when Windows Terminal is enough.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "best terminal for claude code windows",
    "best windows terminal for claude code",
    "best terminal for codex windows",
    "claude code windows terminal",
    "claude code windows notifications",
    "claude code wsl or windows",
    "terminal for windows developers",
    "windows on arm terminal",
  ],
  alternates: {
    canonical: WINDOWS_TERMINAL_DEVELOPERS_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: WINDOWS_TERMINAL_DEVELOPERS_PATH,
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
    path: WINDOWS_TERMINAL_DEVELOPERS_PATH,
    about: [
      "best terminal for Claude Code on Windows",
      "Codex on Windows",
      "Claude Code notifications in Windows Terminal",
      "Claude Code in WSL",
      "terminal for Windows developers",
    ],
    dateModified: TERMINALS_CHECKED,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    {
      name: "Best terminal for Claude Code on Windows",
      path: WINDOWS_TERMINAL_DEVELOPERS_PATH,
    },
  ]),
];

export default function TerminalForWindowsDevelopersPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <OsHero
        os="windows"
        eyebrow="Claude Code on Windows · 2027"
        title="The best terminal for Claude Code and Codex on Windows"
        lede="For one or two sessions, use Windows Terminal: it comes with Windows 11. When you lose track of who needs you, pick one that shows each agent's status, like Intelligent Terminal, Warp or lpm. lpm is ours, and it's the download below."
        source="windows-devs-hero"
        jumps={[
          { href: "#at-a-glance", label: "Compare all nine" },
          { href: "#lpm", label: "lpm on Windows" },
        ]}
      />
      <WhichTerminal />
      <AtAGlance />
      <Picks />
      <WindowsTerminalSetup />
      <ComparisonBasis
        reviewed={checkedLabel(TERMINALS_CHECKED)}
        reviewedIso={TERMINALS_CHECKED}
        sources={TERMINAL_SOURCES}
        lpmNote="For signing, we also looked inside the installers."
      />
      <div id="lpm" className="scroll-mt-8 pt-16 sm:pt-20">
        <DemoSection {...WINDOWS_DEMO} />
      </div>
      <OsFeatures
        eyebrow="lpm on Windows"
        title="What lpm puts next to your agents"
        description="Dev servers, logs, copies and Git for each project, in the same window as Claude Code and Codex."
        features={FEATURES}
      />
      <OsInstall
        os="windows"
        title="Install lpm on Windows"
        description="Windows 11 on an x64 PC, with Git for Windows installed. The installer needs no admin rights."
      />
      <OsNotes
        title="What to know about lpm on Windows"
        description="It's the same app as on a Mac, with these differences."
        notes={NOTES}
      />
      <Faq title="Claude Code on Windows, answered" items={FAQ} />
      <RelatedPages
        links={[
          {
            href: BEST_AGENT_APPS_PATH,
            title: "Best apps to run multiple agents",
            description:
              "Ten apps by situation, on every system, and what Claude Code and Codex do without one.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code and Codex",
            description:
              "What a terminal needs when agents run in it all day, on any system.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "A copy or a worktree for each agent, each with its own terminals and services.",
          },
          {
            href: vsPath("cmux"),
            title: "Looking for cmux on Windows?",
            description:
              "The cmux app needs a Mac. How it compares with lpm, which runs on Windows too.",
          },
          {
            href: vsPath("warp"),
            title: "Warp alternatives",
            description:
              "Five free terminals to use in place of Warp, most of them on Windows too.",
          },
          {
            href: LINUX_TERMINAL_DEVELOPERS_PATH,
            title: "Terminal for Linux developers",
            description:
              "lpm as a .deb, .rpm or AppImage, and as a host on a server.",
          },
        ]}
      />
      <OsCta
        os="windows"
        title="See which agent needs you, on Windows."
        body="Free, and in beta for Windows 11 on x64. Install Git for Windows, run the installer, add a project, and open Claude Code or Codex beside its dev servers."
        source="windows-devs-cta"
      />
    </>
  );
}
