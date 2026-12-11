import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import { docsPath } from "@/lib/docs-pages";
import {
  LINUX_HOST_PATH,
  PARALLEL_PATH,
  PORT_IN_USE_PATH,
  PROCFILE_PATH,
  VS_BASE_PATH,
  vsPath,
} from "@/lib/links";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd } from "@/lib/structured-data";
import Commands from "./_components/commands";
import Conversion from "./_components/conversion";
import { PROCFILE_DEMO } from "./_components/demo-tour";
import { PROCFILE_FAQ } from "./_components/faq-data";
import Hero from "./_components/hero";
import Matrix from "./_components/matrix";

const TITLE = "Run a Procfile Locally: Foreman & Overmind Alternative";
const DESCRIPTION =
  "Run your Procfile in a desktop app, with a tab for every process. See every Foreman, Overmind and PM2 command next to its lpm one, and when to keep the tool you have.";

// When the other tools' READMEs and docs, and lpm's own source, were last read
// for this page.
const CHECKED = { label: "December 11, 2026", iso: "2026-12-11" };

const SOURCES = [
  {
    href: "https://github.com/ddollar/foreman/blob/main/man/foreman.1.ronn",
    label: "Foreman's manual",
  },
  {
    href: "https://github.com/DarthSim/overmind#readme",
    label: "Overmind's README",
  },
  {
    href: "https://pm2.keymetrics.io/docs/usage/process-management/",
    label: "PM2's process docs",
  },
  {
    href: "https://pm2.keymetrics.io/docs/usage/startup/",
    label: "its startup docs",
  },
];

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "run procfile locally",
    "procfile runner",
    "procfile mac",
    "foreman alternative",
    "overmind alternative",
    "pm2 alternative local development",
    "overmind without tmux",
    "foreman vs overmind",
    "rails bin/dev alternative",
    "procfile.dev",
  ],
  alternates: { canonical: PROCFILE_PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: PROCFILE_PATH,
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
    path: PROCFILE_PATH,
    about: [
      "Procfile process runners",
      "Foreman alternative",
      "Overmind alternative",
      "PM2 for local development",
    ],
    dateModified: CHECKED.iso,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Run a Procfile", path: PROCFILE_PATH },
  ]),
];

export default function ProcfilePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <DemoSection {...PROCFILE_DEMO} />
      <Conversion />
      <Commands />
      <Matrix />
      <ComparisonBasis
        reviewed={CHECKED.label}
        reviewedIso={CHECKED.iso}
        sources={SOURCES}
      />
      <Faq title="Before you switch" items={PROCFILE_FAQ} />
      <RelatedPages
        links={[
          {
            href: VS_BASE_PATH,
            title: "Every tool compared",
            description:
              "The same question for tmux, iTerm2, Docker Compose, cmux and Conductor.",
          },
          {
            href: vsPath("tmux"),
            title: "lpm vs tmux",
            description:
              "If your Procfile runner is there for its panes, start here.",
          },
          {
            href: docsPath("services"),
            title: "Services in the docs",
            description:
              "Every field a service takes, with an editor you can type in.",
          },
          {
            href: PORT_IN_USE_PATH,
            title: "Port already in use",
            description:
              "Find what is holding port 3000 and free it, on any system.",
          },
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Give each agent its own copy of the app, services and all.",
          },
          {
            href: LINUX_HOST_PATH,
            title: "Run it on a Linux server",
            description:
              "Keep the processes on a server, and watch them from your computer.",
          },
        ]}
      />
      <Cta
        title="Your Procfile is already half the setup."
        description="Download lpm, add the folder, press Start. Your Procfile stays as it is."
        downloadSource="procfile-cta"
      />
    </>
  );
}
