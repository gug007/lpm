import type { Metadata } from "next";
import { CodeBlock } from "@/components/config/code-block";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq, type FaqItem } from "@/components/vs/faq";
import { QuickAnswer } from "@/components/vs/quick-answer";
import { SectionVideo } from "@/components/vs/section-video";
import type { VerdictCard } from "@/components/vs/verdict-cards";
import { WhenToPick } from "@/components/vs/when-to-pick";
import {
  AUTOMATIONS_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  VS_BASE_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
  vsPath,
} from "@/lib/links";
import { CONDUCTOR_FACTS, checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  screenRecordingJsonLd,
  webPageJsonLd,
} from "@/lib/structured-data";
import Checkouts from "./_components/checkouts";
import Matrix from "./_components/matrix";
import Migrate from "./_components/migrate";
import { CONDUCTOR_DEMO } from "./_components/demo-tour";

const PATH = vsPath("conductor");

const TITLE = "Conductor Alternative for Mac, Windows & Linux";
const DESCRIPTION =
  "Conductor runs only on a Mac. lpm gives each Claude Code or Codex agent its own checkout on macOS, Windows or Linux, and can start the dev servers it needs.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "conductor alternative",
    "conductor.build alternative",
    "conductor alternative windows",
    "conductor alternative linux",
    "open source conductor alternative",
    "conductor vs lpm",
    "conductor meta acquisition",
    "is conductor shutting down",
    "run parallel coding agents",
    "claude code workspaces",
    "parallel claude code agents windows",
    "codex parallel agents",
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

const QUICK_ANSWER_QUESTION =
  "What can replace Conductor on Windows, Linux or a Mac?";

const VERDICT_CARDS: [VerdictCard, VerdictCard, VerdictCard] = [
  {
    label: "Conductor",
    title: "Agent workspaces, local or hosted",
    body: "A branch and working tree per task, ten ports for each, comments on diff lines, and on paid plans cloud workspaces that teammates can join.",
  },
  {
    label: "lpm",
    title: "The project around the agents",
    body: "Services behind a port check, up to 50 copies from one prompt, live state on each agent tab, local automations and a free phone app, on all three desktop systems.",
  },
  {
    label: "Both",
    title: "Use both",
    body: "Their settings never touch. Keep Conductor for hosted runs and shared workspaces, and let lpm bring up the stack and the agents on your own machine.",
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is Conductor?",
    answer: `A Mac app that runs several coding agents side by side, each in a workspace with its own branch and working tree. It launches ${CONDUCTOR_FACTS.agents}, shows each workspace's diff, opens the pull request, and on its ${CONDUCTOR_FACTS.cloudPlans} plans adds workspaces that run in its cloud.`,
  },
  {
    question: "Is Conductor shutting down now that it has joined Meta?",
    answer: `No. When the deal was announced on November 4, 2026, Conductor said its cloud would close within weeks. On November 13 its changelog said Conductor is not shutting down and work has resumed, and it shipped ${CONDUCTOR_FACTS.latestRelease}. Its site now reads "Building Conductor at Meta". Read its changelog for the latest.`,
  },
  {
    question: "Does lpm run on Windows and Linux?",
    answer:
      "Yes, in beta. The desktop app installs on Windows 11 x64, where Git for Windows has to be installed first, and on x86-64 Linux from a .deb, an .rpm or an AppImage, and makes the same worktree or full copy per agent there as on a Mac. Conductor's install guide has a waitlist for both systems.",
  },
  {
    question: "What would I give up moving from Conductor?",
    answer:
      "Four things. Ports set aside for every workspace, comments on changed lines that go straight back to the agent, workspaces that run on hosted machines, and teammates prompting inside the same workspace. lpm's nearest answers are own ports for each copy (off until you turn them on), the agent's own tab, a Linux server or second computer of yours as the host, and sharing one terminal tab by link.",
  },
  {
    question: "Is lpm free, and is Conductor?",
    answer: `lpm is MIT-licensed with no paid tier, so the phone app and automations cost nothing. Conductor is free to download and runs on your own agent subscriptions or API keys; its cloud workspaces, routines, API and shared workspaces sit on its ${CONDUCTOR_FACTS.cloudPlans} plans. Neither one charges for the agents themselves.`,
  },
  {
    question: "Can I keep Conductor and add lpm?",
    answer:
      "Yes. Each keeps its own settings and ignores the other's, and both make ordinary Git worktrees. Just give every agent a checkout that only it writes to, whichever app made it.",
  },
];

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    about: [
      "Conductor alternatives",
      "parallel coding agents",
      "Claude Code on Windows and Linux",
      "Git worktrees for AI agents",
      "local dev services",
    ],
    dateModified: CONDUCTOR_FACTS.checked,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "Conductor", path: PATH },
  ]),
  screenRecordingJsonLd("start-project"),
];

export default function LpmVsConductorPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="Conductor alternative · Mac, Windows, Linux"
        title="A Conductor alternative that runs on Windows and Linux too, and starts your dev servers."
        description="Conductor puts each coding agent in a workspace of its own on a Mac. lpm makes the same per-agent checkout on macOS, Windows or Linux, and every checkout already knows which services to start and on which ports."
        verdictLine="Conductor organizes the agents. lpm organizes the project they work in."
        jumpHref="#matrix"
        jumpLabel="Jump to the row-by-row table"
        downloadSource="vs-conductor-hero"
        verdict={VERDICT_CARDS}
      />

      <ComparisonBasis
        reviewed={checkedLabel(CONDUCTOR_FACTS.checked)}
        reviewedIso={CONDUCTOR_FACTS.checked}
        sources={CONDUCTOR_FACTS.sources}
        lpmNote="Every Conductor row comes from one of those pages; lpm's rows were checked against its own source code on the same day. If something has moved on, tell us."
      />

      <QuickAnswer question={QUICK_ANSWER_QUESTION}>
        <p>
          Conductor gives every coding agent a workspace — a branch and working
          tree of its own — and then shows you the diff and opens the pull
          request. It is a Mac app; its install guide lists Windows and Linux as
          not available yet. lpm covers the same ground on all three: each
          Claude Code or Codex agent gets a linked worktree or a full copy of
          the folder, your .env comes along, and you read the diff and open the
          PR from the same window.
        </p>
        <p>
          The difference is everything around the agent. Conductor runs your
          setup script and hands each workspace ten ports. lpm keeps the
          project&apos;s services in a config, starts and stops them one by
          one, checks their ports first, and marks each agent tab working,
          needs you, done or a problem. And lpm has no paid plan at all: the
          phone app and the automations come with the free download.
        </p>
        <CodeBlock filename="Three agents, three checkouts">
          {`lpm start shop
lpm worktree shop --count 3 --run codex --prompt "add Apple Pay to checkout"
lpm status --json`}
        </CodeBlock>
      </QuickAnswer>

      <Checkouts />

      <SectionVideo
        eyebrow="See it"
        title="The stack comes up with one click"
        description="No run script to keep up: Start brings up every service the project declares, each in a live tab of its own."
        clip="start-project"
        label="A project starting in lpm, each service in its own tab with its port."
      />

      <Matrix />

      <Migrate />

      <WhenToPick
        eyebrow="Which one to pick"
        title="Agent workspaces, or the whole project"
        description="Both give each agent its own checkout. Pick by what else you want the tool to run."
        lpm={{
          name: "lpm",
          headline:
            "You want the agents and the dev servers in one window, on whatever desktop you use.",
          points: [
            "You work on Windows or Linux, or switch between one of them and a Mac.",
            "Each agent's checkout should come up with its services running and its ports checked first.",
            "You want automations on your own machine and a phone app on Android as well as iPhone, at no cost.",
            "You want the stack in a file the branch carries, so teammates get it with the code.",
            "You want the source: lpm is MIT and builds from its public repository.",
          ],
        }}
        competitor={{
          name: "Conductor",
          headline:
            "You want agent workspaces on a Mac, with a hosted place to run them.",
          points: [
            "Cloud workspaces matter to you, or teammates need to prompt in the same workspace.",
            "You review by commenting on changed lines and sending those comments back to the agent.",
            "Several copies of one app must listen at once with no config, which ten ports per workspace gives you.",
          ],
        }}
      />

      <DemoSection {...CONDUCTOR_DEMO} />

      <Faq title="Questions about Conductor and lpm" items={FAQ_ITEMS} />

      <RelatedPages
        links={[
          {
            href: PARALLEL_PATH,
            title: "Run Claude Code in parallel",
            description:
              "Several agents on one repo at once, and what keeps them from colliding.",
          },
          {
            href: WORKTREE_AGENTS_PATH,
            title: "Git worktrees for AI agents",
            description:
              "Worktree, full copy or the agent's own flag, weighed for parallel work.",
          },
          {
            href: AUTOMATIONS_PATH,
            title: "Schedule Claude Code tasks",
            description:
              "Agent prompts that run on a timer, after a failed CI run or when another agent finishes.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm on your phone",
            description:
              "Terminals, services and agent alerts from your computer, on iPhone, iPad and Android.",
          },
          {
            href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
            title: "lpm on Windows",
            description:
              "What the Windows 11 build runs, and what it needs installed first.",
          },
          {
            href: vsPath("cmux"),
            title: "lpm vs cmux",
            description:
              "Another app built for coding agents, compared on the terminal side.",
          },
        ]}
      />

      <Cta
        title="Give every agent a checkout of its own."
        description="Free under MIT for macOS, Windows and Linux. Point it at a repo, start the services, and open Claude Code or Codex in a copy made for it."
        downloadSource="vs-conductor-cta"
      />
    </>
  );
}
