import type { Metadata } from "next";
import { RelatedPages } from "@/components/related-pages";
import { Cta } from "@/components/vs/cta";
import { docsPath } from "@/lib/docs-pages";
import { hubOnlyPath, PARALLEL_PATH, PROCFILE_PATH, STACKS_PATH, stackPath } from "@/lib/links";
import { plainText, STACKS } from "@/lib/stacks";
import {
  breadcrumbJsonLd,
  itemListJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { AlsoDetected } from "./_components/also-detected";
import { StacksGrid } from "./_components/stacks-grid";
import { StacksPageHero } from "./_components/stacks-page-hero";

const TITLE = "Run Any Stack Locally: Next.js, Django, Rails and More";
const DESCRIPTION =
  "Add a folder and lpm writes the dev servers, workers and ports for you. See the exact config for Next.js, Vite, Django, Rails, Laravel, Spring Boot, Go and more.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "run project locally",
    "local development environment",
    "dev server manager",
    "start dev servers mac",
    "monorepo dev servers",
    "local dev environment for ai agents",
  ],
  alternates: { canonical: STACKS_PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: STACKS_PATH,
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
    path: STACKS_PATH,
    about: ["Service detection", "Local development", "Dev servers"],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Stacks", path: STACKS_PATH },
  ]),
  itemListJsonLd(
    STACKS.map((stack) => ({
      name: plainText(stack.title),
      path: stackPath(stack.slug),
      description: stack.description,
    })),
  ),
];

export default function StacksPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <StacksPageHero
        eyebrow="Service detection"
        title="Add a folder. lpm works out how to run it."
        intro="lpm reads your repo's own files and writes a service for everything it can run, with its folder and port. It runs on your computer, without AI, so adding a project takes a moment. Pick your stack to see the exact file it writes."
        source="stacks-hero"
        jumpHref="#stacks"
        jumpLabel={`${STACKS.length} stacks, with the config for each`}
      />
      <StacksGrid />
      <AlsoDetected />
      <RelatedPages
        links={[
          {
            href: docsPath("detection"),
            title: "Service detection in the docs",
            description:
              "Where lpm looks, how it names services, and its limits.",
          },
          {
            href: PROCFILE_PATH,
            title: "Run a Procfile",
            description:
              "Every Foreman, Overmind and PM2 command next to its lpm one.",
          },
          {
            href: hubOnlyPath("docker-compose"),
            title: "lpm vs Docker Compose",
            description: "When containers are enough, and when they aren't.",
          },
          {
            href: docsPath("services"),
            title: "Services in the docs",
            description: "Every field a service takes, from cwd to ready checks.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description: "Give each agent its own copy of the app, services and all.",
          },
          {
            href: docsPath("ask-your-agent"),
            title: "Ask your agent",
            description: "Let an AI agent write the rest of the config for you.",
          },
        ]}
      />
      <Cta
        title="Your stack is already set up."
        description="Download lpm, add the folder, press Start. Nothing in your repo changes."
        downloadSource="stacks-cta"
      />
    </>
  );
}
