import type { Metadata } from "next";
import Faq from "@/app/claude-code-codex-token-usage/_components/faq";
import { RelatedPages } from "@/components/related-pages";
import {
  LIMIT_CALCULATOR_PATH,
  STATUSLINE_GENERATOR_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
} from "@/lib/links";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import Cta from "./_components/cta";
import { FAQ_ITEMS } from "./_components/faq-data";
import FieldReference from "./_components/field-reference";
import Generator from "./_components/generator";
import Hero from "./_components/hero";
import SetupSteps from "./_components/setup-steps";

const TITLE = "Claude Code Statusline Generator (Free) + Codex Config";
const DESCRIPTION =
  "Build a Claude Code statusline in your browser: pick model, context, usage limits, cost and Git branch, preview it, and copy a ready script. Codex config too.";
const SHARE_TITLE = "Claude Code statusline generator";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "Claude Code statusline generator",
    "Claude Code status line",
    "Claude Code statusline script",
    "Claude Code statusLine settings.json",
    "Codex status line",
    "Codex statusline config",
    "ccstatusline alternative",
  ],
  alternates: {
    canonical: STATUSLINE_GENERATOR_PATH,
  },
  openGraph: {
    title: SHARE_TITLE,
    description: DESCRIPTION,
    type: "website",
    url: STATUSLINE_GENERATOR_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: DESCRIPTION,
  },
};

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: STATUSLINE_GENERATOR_PATH,
    about: [
      "Claude Code status line",
      "Claude Code statusLine setting",
      "Codex status line",
      "Codex config.toml",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Claude Code Statusline Generator", path: STATUSLINE_GENERATOR_PATH },
  ]),
  faqJsonLd(FAQ_ITEMS),
];

export default function ClaudeCodeStatuslineGeneratorPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <Generator />
      <SetupSteps />
      <FieldReference />
      <div className="border-t border-gray-200 dark:border-gray-800">
        <Faq items={FAQ_ITEMS} title="Claude Code and Codex statuslines, answered" />
      </div>
      <RelatedPages
        links={[
          {
            href: STATUSLINE_PATH,
            title: "Statusline editor in lpm",
            description:
              "Set up the Claude Code or Codex statusline from Settings with a live preview, no script or config file.",
          },
          {
            href: TOKEN_USAGE_PATH,
            title: "Claude Code & Codex usage and limits",
            description:
              "The 5-hour and weekly meters your statusline shows, plus tokens and estimated cost per project.",
          },
          {
            href: LIMIT_CALCULATOR_PATH,
            title: "Claude Code limit calculator",
            description:
              "Enter your 5-hour or weekly usage and see whether you'll run out before it resets.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
