import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { LessonSection } from "@/components/lesson-section";
import { RelatedPages } from "@/components/related-pages";
import {
  AI_AGENTS_PATH,
  CHAT_VIEW_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  REVIEW_CHANGES_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
} from "@/lib/links";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
  youtubeLessonJsonLd,
} from "@/lib/structured-data";
import AppsTable from "./_components/apps-table";
import Cta from "./_components/cta";
import { CHAT_DEMO } from "./_components/demo-tour";
import Faq from "./_components/faq";
import Hero from "./_components/hero";
import HowItWorks from "./_components/how-it-works";
import PainPoints from "./_components/pain-points";
import ProofStrip from "./_components/proof-strip";
import { SideBySide } from "./_components/side-by-side";

// The title holds the words of "claude code terminal" and "claude code ui", the
// description "gui", the most searched UI-intent word. The terminal-vs-desktop-app
// searches are covered by the comparison table and FAQ.
const TITLE = "Better Claude Code & Codex Terminal UI: Chat View";
const DESCRIPTION =
  "Want a Claude Code or Codex GUI but keep the terminal? lpm shows the same session as a chat: a line per step, diffs a click away, Copy on every reply.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "claude code terminal ui",
    "better claude code terminal ui",
    "codex cli ui",
    "claude code chat",
    "claude code gui",
    "codex cli gui",
    "claude code terminal vs desktop app",
    "codex app vs cli",
  ],
  alternates: {
    canonical: CHAT_VIEW_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: CHAT_VIEW_PATH,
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
    path: CHAT_VIEW_PATH,
    about: [
      "Claude Code terminal UI",
      "Codex CLI UI",
      "Claude Code terminal vs desktop app",
      "Codex app vs CLI",
      "Claude Code chat view",
      "Codex chat view",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Claude Code & Codex Terminal UI", path: CHAT_VIEW_PATH },
  ]),
  youtubeLessonJsonLd("chat-mode"),
];

export default function ClaudeCodeTerminalUiPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <SideBySide />
      <ProofStrip />
      <PainPoints />
      <AppsTable />
      <HowItWorks />
      <DemoSection {...CHAT_DEMO} />
      <LessonSection
        lesson="chat-mode"
        title="Switch a Claude Code tab to Chat"
        description="Two minutes in the real app: a prompt in the terminal, the same turn as a chat, and the chat on a phone."
        steps={[
          {
            title: "Start in the terminal",
            body: "Send Claude Code a prompt in its tab, as you always do.",
          },
          {
            title: "Switch to Chat",
            body: "Press Chat at the right of the tab bar, even mid-turn. Each step is one line you can open.",
          },
          {
            title: "Send the next prompt",
            body: "Type in the message box under the chat. It goes to the same session.",
          },
          {
            title: "Read it on your phone",
            body: "lpm Link shows the same chat, so you can follow a turn away from your desk.",
          },
        ]}
      />
      <Faq />
      <RelatedPages
        links={[
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "Every Claude Code and Codex session beside its project, with a chime when one needs you.",
          },
          {
            href: REVIEW_CHANGES_PATH,
            title: "Review changes in the terminal",
            description:
              "Read the diff an agent left, file by file, and commit without leaving the window.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm Link on your phone",
            description:
              "The same chat view for Claude Code and Codex on iPhone, iPad and Android.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Send one prompt to several copies of your project and keep the best answer.",
          },
          {
            href: STATUSLINE_PATH,
            title: "Claude Code & Codex statusline",
            description:
              "Context left and your 5-hour and weekly limits, right under the prompt.",
          },
          {
            href: TOKEN_USAGE_PATH,
            title: "Claude Code & Codex token usage",
            description:
              "Tokens, estimated spend and sessions per project in one local dashboard.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
