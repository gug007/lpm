import type { Metadata } from "next";
import { RelatedPages } from "@/components/related-pages";
import { AI_AGENTS_PATH, AUTOMATIONS_PATH, MOBILE_PATH, WATCH_PATH } from "@/lib/links";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd, youtubeLessonJsonLd } from "@/lib/structured-data";
import Cta from "./_components/cta";
import Faq from "./_components/faq";
import FeatureSection from "./_components/feature-section";
import { FEATURES } from "./_components/features-data";
import Hero from "./_components/hero";
import Setup from "./_components/setup";
import WatchLesson from "./_components/watch-lesson";

// Google autocomplete offers "claude code apple watch app / notification",
// "control claude code from apple watch" and "codex apple watch app".
const TITLE = "Claude Code & Codex on Apple Watch: Answer Your AI Agents";
const DESCRIPTION =
  "Allow or deny Claude Code and Codex permission prompts, pick their choices, reply when a turn finishes, and start new work by voice, all from your Apple Watch.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "claude code apple watch",
    "claude code apple watch app",
    "claude code apple watch notification",
    "control claude code from apple watch",
    "claude code on apple watch",
    "codex apple watch",
    "codex apple watch app",
    "ai agent apple watch",
    "approve claude code from apple watch",
  ],
  alternates: {
    canonical: WATCH_PATH,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: WATCH_PATH,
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
    path: WATCH_PATH,
    about: [
      "Claude Code on Apple Watch",
      "Codex on Apple Watch",
      "Claude Code notifications on Apple Watch",
      "Approve Claude Code permission prompts",
      "AI agents on Apple Watch",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "AI agents on Apple Watch", path: WATCH_PATH },
  ]),
  youtubeLessonJsonLd("claude-code-codex-apple-watch"),
];

export default function AgentsOnAppleWatchPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <WatchLesson />
      {FEATURES.map((feature, i) => (
        <FeatureSection key={feature.id} feature={feature} tinted={i % 2 === 1} />
      ))}
      <Setup />
      <Faq />
      <RelatedPages
        links={[
          {
            href: MOBILE_PATH,
            title: "lpm Link on your phone",
            description:
              "Live terminals, a full composer, diff review and push on iPhone, iPad and Android.",
          },
          {
            href: AUTOMATIONS_PATH,
            title: "Schedule Claude Code tasks",
            description:
              "Run Claude Code or Codex on a schedule, and answer their questions from your wrist.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "Every Claude Code and Codex session beside its project, with a chime when one needs you.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
