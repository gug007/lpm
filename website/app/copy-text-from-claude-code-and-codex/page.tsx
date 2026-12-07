import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import {
  AI_AGENTS_PATH,
  CHAT_VIEW_PATH,
  COPY_TEXT_PATH,
  MOBILE_PATH,
  REVIEW_CHANGES_PATH,
} from "@/lib/links";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd } from "@/lib/structured-data";
import CopySteps from "./_components/copy-steps";
import Cta from "./_components/cta";
import { COPY_DEMO } from "./_components/demo-tour";
import Faq from "./_components/faq";
import Hero from "./_components/hero";
import { PasteTest } from "./_components/paste-test";
import WaysToCopy from "./_components/ways-to-copy";
import WhyItBreaks from "./_components/why-it-breaks";

// "how to copy text from claude code (terminal)" leads the autocomplete, with
// "without line breaks" and "copy paste not working" close behind; Codex
// searches use the same words.
const TITLE = "How to Copy Text from Claude Code & Codex (No Line Breaks)";
const DESCRIPTION =
  "Copying from the Claude Code or Codex terminal adds line breaks, indents and ⏺ marks. lpm's chat view puts Copy on every reply, code block and command.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "how to copy text from claude code",
    "claude code copy text from terminal",
    "copy from claude code without line breaks",
    "claude code copy paste not working",
    "claude code copy last response",
    "claude code copy as markdown",
    "codex cli copy text",
    "how to copy from codex cli",
    "codex copy as markdown",
  ],
  alternates: {
    canonical: COPY_TEXT_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: COPY_TEXT_PATH,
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
    path: COPY_TEXT_PATH,
    about: [
      "Copy text from Claude Code",
      "Copy text from Codex CLI",
      "Claude Code copy paste",
      "Claude Code line breaks",
      "Copy as Markdown",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Copy text from Claude Code & Codex", path: COPY_TEXT_PATH },
  ]),
];

export default function CopyTextPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <PasteTest />
      <CopySteps />
      <WaysToCopy />
      <WhyItBreaks />
      <DemoSection {...COPY_DEMO} />
      <Faq />
      <RelatedPages
        links={[
          {
            href: CHAT_VIEW_PATH,
            title: "Claude Code & Codex terminal UI",
            description:
              "The chat view in full: a line per step, diffs a click away, and the terminal one key away.",
          },
          {
            href: REVIEW_CHANGES_PATH,
            title: "Review changes in the terminal",
            description:
              "Read the diff an agent left, file by file, and commit without leaving the window.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "Every Claude Code and Codex session beside its project, with a chime when one needs you.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm Link on your phone",
            description:
              "The same chat, with Copy on every reply, on iPhone, iPad and Android.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
