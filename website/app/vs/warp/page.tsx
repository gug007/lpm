import type { Metadata } from "next";
import { CodeBlock } from "@/components/config/code-block";
import { DemoSection } from "@/components/home/demo";
import { MUTED_LINK } from "@/components/prose";
import { RelatedPages } from "@/components/related-pages";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { ComparisonHero } from "@/components/vs/comparison-hero";
import { Cta } from "@/components/vs/cta";
import { Faq } from "@/components/vs/faq";
import { QuickAnswer } from "@/components/vs/quick-answer";
import type { VerdictCard } from "@/components/vs/verdict-cards";
import { WhenToPick } from "@/components/vs/when-to-pick";
import {
  AI_AGENTS_PATH,
  BEST_TERMINAL_MAC_PATH,
  COPY_TEXT_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  VS_BASE_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  vsPath,
} from "@/lib/links";
import { WARP_FACTS, checkedLabel } from "@/lib/rival-facts";
import {
  breadcrumbJsonLd,
  jsonLdString,
  webPageJsonLd,
} from "@/lib/structured-data";
import { WARP_DEMO } from "./_components/demo-tour";
import { FAQ_ITEMS } from "./_components/faq-items";
import Matrix from "./_components/matrix";
import TerminalPicks from "./_components/terminal-picks";

const PATH = vsPath("warp");

const TITLE = "Warp Alternatives for Mac, Windows & Linux (Free)";
const DESCRIPTION =
  "Five free, open-source Warp alternatives, and how lpm differs: it finds your dev servers, starts them together, and gives Claude Code and Codex a tab each.";

const TAB_CONFIG = `name = "Shop"

[[panes]]
id = "web"
type = "terminal"
directory = "~/code/shop"
commands = ["npm run dev"]`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "warp alternative",
    "warp alternatives",
    "warp terminal alternative",
    "warp alternative open source",
    "warp alternative windows",
    "warp alternative linux",
    "warp alternative mac",
    "warp vs lpm",
    "terminal like warp without ai",
    "warp claude code",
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

const VERDICT_CARDS: [VerdictCard, VerdictCard, VerdictCard] = [
  {
    label: "Warp",
    title: "Stay with Warp for",
    body: "Commands and output in blocks, a real text editor at the prompt, an agent of its own, and builds for ARM computers.",
  },
  {
    label: "lpm",
    title: "Choose lpm for",
    body: "Dev servers it finds and starts for you, a second copy of the project for a second agent, and nothing to sign up for.",
  },
  {
    label: "Both",
    title: "Use the two together",
    body: "Let lpm run the servers and the agents. On a Mac, Open in Warp takes you to the same folder when you want blocks.",
  },
];

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    about: [
      "Warp alternatives",
      "open-source terminals for macOS, Windows and Linux",
      "running dev servers from one window",
      "Claude Code and Codex in a terminal",
    ],
    dateModified: WARP_FACTS.checked,
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Compare", path: VS_BASE_PATH },
    { name: "Warp", path: PATH },
  ]),
];

export default function LpmVsWarpPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <ComparisonHero
        eyebrow="lpm vs Warp"
        title="A Warp alternative that starts your whole project."
        description="Warp makes the command line nicer to type in. lpm takes care of what you'd type there every morning: the dev servers, their ports, and a tab for each coding agent."
        verdictLine="If you like Warp as a terminal, keep it. lpm does a different job, and they get along."
        jumps={[
          { href: "#alternatives", label: "Warp alternatives" },
          { href: "#matrix", label: "Row by row" },
        ]}
        downloadSource="vs-warp-hero"
        verdict={VERDICT_CARDS}
      />

      <ComparisonBasis
        reviewed={checkedLabel(WARP_FACTS.checked)}
        reviewedIso={WARP_FACTS.checked}
        sources={WARP_FACTS.sources}
      />

      <QuickAnswer question="What is a good alternative to Warp?">
        <p>
          For a terminal without AI, try Ghostty on a Mac or Linux, Windows
          Terminal on a PC, or WezTerm if you move between them. All three are
          free.{" "}
          <a href="#alternatives" className={MUTED_LINK}>
            Each is described below
          </a>
          .
        </p>
        <p>
          If what you want is less setup, look at lpm. In Warp, a Tab Config
          brings back a tab with its panes and startup commands, and someone
          has to describe that tab first:
        </p>
        <CodeBlock filename="~/.warp/tab_configs/shop.toml">
          {TAB_CONFIG}
        </CodeBlock>
        <p>
          In lpm you add the folder. It reads the repo, lists the servers with
          their ports, and the Start button brings them all up. You can stop or
          restart one without touching the rest, and they keep running after
          you close the app.
        </p>
      </QuickAnswer>

      <TerminalPicks />

      <Matrix />

      <DemoSection {...WARP_DEMO} />

      <WhenToPick
        title="Which one fits how you work"
        description="Warp is a terminal with AI built in. lpm is a home for your projects, with a terminal built in."
        lpm={{
          name: "lpm",
          headline: "You run several projects, and each one needs servers.",
          points: [
            "You're tired of opening the same tabs and typing the same commands after every restart.",
            "You want to see at a glance which project is up and which agent is waiting.",
            "You give two agents the same task and want each in its own folder.",
            "You want to use Claude Code or Codex with the plan you have, and no second AI bill.",
          ],
        }}
        competitor={{
          name: "Warp",
          headline: "You live at the command line and want it to do more.",
          points: [
            "You want to edit commands like text and fold away long output.",
            "You use Warp's own agent, or its cloud agents.",
            "Your team shares commands and notebooks in Warp Drive.",
            "Your Windows or Linux computer has an ARM processor.",
          ],
        }}
      />

      <Faq title="Warp and lpm: common questions" items={FAQ_ITEMS} />

      <RelatedPages
        links={[
          {
            href: vsPath("ghostty"),
            title: "lpm vs Ghostty",
            description:
              "The fast, plain terminal many people leave Warp for, and what it leaves to you.",
          },
          {
            href: BEST_TERMINAL_MAC_PATH,
            title: "Best terminal for Mac",
            description: "Eight free Mac terminals in one table, Warp included.",
          },
          {
            href: AI_AGENTS_PATH,
            title: "Best terminal for Claude Code & Codex",
            description:
              "What matters once an agent, not you, does most of the typing.",
          },
          {
            href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
            title: "lpm on Windows",
            description: "Git Bash, WSL folders, and what the beta still lacks.",
          },
          {
            href: LINUX_TERMINAL_DEVELOPERS_PATH,
            title: "lpm on Linux",
            description: "Which package to install, on a desktop or a server.",
          },
          {
            href: COPY_TEXT_PATH,
            title: "Copy text from Claude Code & Codex",
            description:
              "Get an answer out of the terminal with its paragraphs and tables intact.",
          },
        ]}
      />

      <Cta
        title="Try it next to Warp."
        description="lpm is free, open source and has no account. Add one project, press Start, and see if you still need the tabs."
        downloadSource="vs-warp-cta"
      />
    </>
  );
}
