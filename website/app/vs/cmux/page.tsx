import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/config/code-block";
import { DemoSection } from "@/components/home/demo";
import { MUTED_LINK } from "@/components/prose";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq, type FaqItem } from "@/components/vs/faq";
import { QuickAnswer } from "@/components/vs/quick-answer";
import type { VerdictCard } from "@/components/vs/verdict-cards";
import { WhenToPick } from "@/components/vs/when-to-pick";
import {
  AI_AGENTS_PATH,
  CONNECT_AGENTS_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  MOBILE_PATH,
  REVIEW_CHANGES_PATH,
  VS_BASE_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
  vsPath,
} from "@/lib/links";
import { CMUX_FACTS, checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import FanOut from "./_components/fan-out";
import Matrix from "./_components/matrix";
import Migrate from "./_components/migrate";
import OnWindows from "./_components/on-windows";
import { CMUX_DEMO } from "./_components/demo-tour";

const PATH = vsPath("cmux");

const TITLE = "cmux Alternative for Windows, Linux & Mac (Free)";
const DESCRIPTION =
  "The cmux app is Mac only; lpm also has Windows 11 and Linux builds. It adds the project around Claude Code and Codex: services, agent status, 1–50 copies.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "cmux alternative",
    "cmux alternative mac",
    "cmux alternative windows",
    "cmux alternative linux",
    "cmux vs lpm",
    "manaflow cmux",
    "is cmux open source",
    "parallel claude code agents",
    "run multiple codex agents",
    "claude code agent manager",
    "run multiple claude code agents at once",
    "agent terminal macos",
    "claude code multiple projects",
    "does cmux use tmux",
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

const QUICK_ANSWER_QUESTION = "Is there a cmux for Windows or Linux?";

const VERDICT_CARDS: [VerdictCard, VerdictCard, VerdictCard] = [
  {
    label: "cmux",
    title: "The terminal",
    body: "Vertical tabs with branch and PR status, split panes, a browser pane a script can snapshot and click, cmux ssh for a remote workspace, and a socket API over all of it.",
  },
  {
    label: "lpm",
    title: "The project",
    body: "Start the stack, check the ports, fan one prompt out to 50 copies, and read working, needs you, done or a problem off each Claude Code or Codex tab.",
  },
  {
    label: "Both",
    title: "Run both",
    body: "They configure different things and neither reads the other's config. You can keep cmux as the terminal and let lpm own which project is up.",
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is cmux?",
    answer:
      "A native macOS terminal from Manaflow built around AI coding agents: vertical tabs showing branch and PR status, split panes, a notification panel, a scriptable browser pane, and a CLI plus Unix socket to control all of it. It renders through libghostty and reads your Ghostty config for themes and fonts.",
  },
  {
    question: "Is there a cmux for Windows?",
    answer:
      "Not the cmux app. It is written in Swift and AppKit, and its README says macOS only, for now. What does run on Windows is cmux TUI, a separate program that works inside a terminal you already have, much like tmux. lpm has a desktop app for Windows 11 x64, in beta. Install Git for Windows first: lpm runs services, agents and Git in its Git Bash. Code that lives in WSL works too — add it with + → WSL folder and its services, terminals and agents run inside that distro.",
  },
  {
    question: "Does cmux run on Linux?",
    answer:
      "Not as a desktop app. cmux TUI, a separate terminal program, has builds for x64 and Arm64 Linux, and cmux ssh opens a workspace on a Linux machine, but the cmux window itself needs a Mac. lpm installs on x86-64 Linux with glibc 2.35 or newer, from a .deb, an .rpm or an AppImage, in beta, and the same build can run on a server you drive from lpm on another computer.",
  },
  {
    question: "Is cmux free and open source?",
    answer:
      `Yes. The terminal is free and ships under GPL-3.0-or-later; its repository adds that commercial terms may be available where the GPL will not do. Paid plans start at ${CMUX_FACTS.cheapestPlan} and add ${CMUX_FACTS.paidPlansAdd}, and its iPhone and iPad app, in beta on the App Store, comes with the Pro plan at ${CMUX_FACTS.phonePlan}. lpm is MIT and has nothing to buy, its phone app included. Cost is not the reason to choose between them.`,
  },
  {
    question: "Can I run several Claude Code or Codex agents at once?",
    answer:
      "In cmux each agent gets its own tab, so two agents in the same folder still edit the same files. lpm splits the repo first — up to 50 copies at a time, each one a linked worktree on a branch of its own or a full folder copy that keeps its Git history — and queues the same prompt in every copy, with working, needs you, done or a problem on the agent tab that owns it. What the copies still share is databases, and ports unless you give each copy its own.",
  },
  {
    question: "Can lpm and cmux run side by side?",
    answer:
      "Yes, on a Mac, and it is a reasonable setup. cmux configures your terminal; lpm describes your projects. Neither reads the other's config.",
  },
  {
    question: "How do I move a cmux setup to lpm?",
    answer:
      "Not much. A cmux workspace command can open your processes in panes, but lpm reads the stack from the repo itself. Add the folder in lpm and it lists the services it finds in the repo — package.json scripts, a Procfile or Gemfile, compose files — for you to prune, with Generate with AI in the config editor if you want another draft. A command you kept as a cmux action becomes an lpm action: one click, or lpm run.",
  },
  {
    question: "Does lpm need tmux?",
    answer:
      "No — and cmux does not need it either. lpm never puts your services inside tmux and does not require it on the machine: the services keep running when you quit lpm, reopening the app picks them up again, and there is no .tmux.conf anywhere in that.",
  },
];

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    about: [
      "cmux alternatives",
      "parallel Claude Code agents",
      "parallel Codex agents",
      "AI agent terminal for macOS",
      "project-level service control",
    ],
    dateModified: CMUX_FACTS.checked,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "cmux", path: PATH },
  ]),
];

export default function LpmVsCmuxPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="cmux alternative · Mac, Windows, Linux"
        title="A cmux alternative for Windows, Linux and Mac that runs Claude Code and Codex on whole projects."
        description={
          <>
            The cmux app needs a Mac. On Windows and Linux there is only cmux
            TUI, which works inside a terminal you already have. lpm is a
            desktop app for{" "}
            <Link href={WINDOWS_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
              Windows 11
            </Link>
            ,{" "}
            <Link href={LINUX_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
              Linux
            </Link>{" "}
            and macOS. It gives Claude Code and Codex a tab each and starts the
            project they work on.
          </>
        }
        verdictLine="cmux owns the terminal. lpm owns the project the agents run inside."
        jumpHref="#matrix"
        jumpLabel="Jump to the row-by-row table"
        downloadSource="vs-cmux-hero"
        verdict={VERDICT_CARDS}
      />

      <QuickAnswer question={QUICK_ANSWER_QUESTION}>
        <p>
          Not the cmux app: it is written in Swift and AppKit, and its README
          says macOS only, for now. What runs on Windows and Linux is cmux TUI,
          a separate program with workspaces, tabs and panes that works inside a
          terminal you already have, much like tmux. lpm is a desktop app on all
          three, with a beta for{" "}
          <Link href={WINDOWS_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
            Windows 11 x64
          </Link>{" "}
          and one for{" "}
          <Link href={LINUX_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
            x86-64 Linux
          </Link>
          . Each Claude Code or Codex agent gets the same project there as on a
          Mac: its services, a port check at start, and a checkout of its own.
        </p>
        <p>
          On a Mac, where both run, they draw the line in different places.
          cmux is the terminal: vertical tabs showing branch and PR status, split panes, a browser
          pane that scripts can click through, and a Unix socket that can create
          workspaces and read the screen. lpm is the project: it starts and
          stops the services the agent needs, checks the declared ports first,
          and splits the repo before the agents start — a linked worktree
          branched off the current commit, or a straight copy of the folder
          that keeps its own Git history — so nothing one agent writes
          lands on top of another&apos;s work.
        </p>
        <p>
          Both are free to use, and their configs describe different things,
          so running both on a Mac is a normal setup rather than a compromise.
        </p>
        <CodeBlock filename="Three agents, one prompt">
          {`lpm start api
lpm worktree api --count 3 --run claude --prompt "fix the flaky auth test"
lpm status --json`}
        </CodeBlock>
      </QuickAnswer>

      <OnWindows />

      <ComparisonBasis
        reviewed={checkedLabel(CMUX_FACTS.checked)}
        reviewedIso={CMUX_FACTS.checked}
        sources={CMUX_FACTS.sources}
        lpmNote="Every cmux row traces to those pages; lpm's own rows were read back out of the app's source on December 26, 2026. Tell us what has drifted."
      />

      <FanOut />

      <DemoSection {...CMUX_DEMO} />

      <Matrix />

      <Migrate />

      <WhenToPick
        eyebrow="Which one to pick"
        title="Terminal-first, or project-first"
        description="On a Mac both are native and open source, and the split is which half of the agent workflow you want the tool to own. On Windows and Linux, you choose between lpm's desktop app and cmux TUI, which works inside your terminal."
        lpm={{
          name: "lpm",
          headline:
            "You want one switcher that owns starting, stopping, duplicating, and switching whole projects.",
          points: [
            "You want a desktop app on Windows or Linux, where cmux has only its terminal version, or you move between one of them and a Mac.",
            "You want the whole project to come up with the agent: services, profiles, a port check at start, and a diff pane before you keep anything.",
            "You keep several repos in play at once and want one window that already knows each one's services and which agents are busy in it.",
            "You want lpm to list the services as the repo is added, with an agent CLI on hand for a second draft.",
            "You want the services in a file the branch carries, so a teammate on that branch gets the same stack.",
            "You fan one prompt out to several copies of the repo, each agent on its own checkout.",
          ],
        }}
        competitor={{
          name: "cmux",
          headline:
            "You want a native macOS terminal with agent ergonomics baked in.",
          points: [
            "You want the terminal itself to be programmable: vertical tabs, splits, a browser pane your scripts can click through, and cmux.json behind all of it.",
            "You want libghostty doing the rendering. lpm takes the font, size and colors from your Ghostty config, though not from a theme that lives only inside cmux.app.",
            "Your work is one repo at a time, and project juggling isn't your bottleneck.",
          ],
        }}
      />

      <Faq title="Questions about cmux and lpm" items={FAQ_ITEMS} />

      <RelatedPages
        links={[
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "Agent terminals side by side, and what each one hands a running agent.",
          },
          {
            href: WORKTREE_AGENTS_PATH,
            title: "Git worktrees for AI agents",
            description:
              "One agent per branch, and the ignored files a fresh checkout never brings along.",
          },
          {
            href: CONNECT_AGENTS_PATH,
            title: "Connect AI agents to your projects",
            description:
              "Hand Claude Code and Codex a CLI that starts services, reads logs, and fans out copies.",
          },
          {
            href: REVIEW_CHANGES_PATH,
            title: "Review changes before you commit",
            description:
              "Read what an agent wrote file by file, beside the services it was working against.",
          },
          {
            href: vsPath("iterm2"),
            title: "lpm vs iTerm2",
            description:
              "The same split, weighed against the emulator you may already keep open all day.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm on your phone",
            description:
              "Open a terminal tab running on your computer, type into it, and get a push when Claude Code, Codex or Gemini CLI is waiting on you.",
          },
        ]}
      />

      <Cta
        title="Run your projects, your way."
        description="lpm is free under MIT and native on macOS, Windows and Linux. Add a repo, let lpm list its services, and keep cmux open beside it."
        downloadSource="vs-cmux-cta"
      />
    </>
  );
}
