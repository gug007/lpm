import Link from "next/link";
import { FeatureMatrix, type MatrixRow } from "@/components/vs/feature-matrix";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { MOBILE_PATH, PORT_IN_USE_PATH } from "@/lib/links";
import { WARP_FACTS } from "@/lib/rival-facts";

const LINK =
  "font-medium underline underline-offset-2 hover:text-gray-900 dark:hover:text-white";

const ROWS: MatrixRow[] = [
  {
    label: "Computers it installs on",
    lpm: "macOS 12 or later; Windows 11 x64 and x86-64 Linux, in beta",
    competitor: "macOS, Windows and Linux, with ARM builds for all three",
  },
  {
    label: "What one click on a project opens",
    lpm: "every server it needs, each in a tab of its own",
    competitor: "a Tab Config: a tab with your folder, panes and startup commands",
  },
  {
    label: "Who writes down what to start",
    lpm: "lpm drafts it from package.json, a Procfile, a compose file and more",
    competitor:
      "you do in TOML, or save a tab you already set up, or describe it to Warp's agent",
  },
  {
    label: "Stopping one server and leaving the others up",
    lpm: "a button on that service, or lpm service api stop",
    competitor: "you stop it in its pane",
  },
  {
    label: "Another program already holds the port",
    lpm: "you're told which one before anything starts, and can stop it there",
    competitor: "not documented",
  },
  {
    label: "Folders for agents working in parallel",
    lpm: "worktrees or whole copies, up to 50 in one go, .env included",
    competitor:
      "it recognizes worktrees, and a Tab Config can make one with a generated branch name",
  },
  {
    label: "Coding agents it knows by name",
    lpm: STATUS_AGENT_NAMES,
    competitor:
      "sixteen, Claude Code, Codex, Cursor CLI, Gemini CLI and Copilot CLI among them",
  },
  {
    label: "Telling you an agent has stopped to ask",
    lpm: "on for every agent in the row above, with nothing to install",
    competitor: "Claude Code, Codex and OpenCode, after adding a plugin once",
  },
  {
    label: "An AI agent of its own",
    lpm: "none; you bring the agents you already pay for",
    competitor: "Warp Agent, on Warp's plans or your own API keys",
  },
  {
    label: "Typing a command",
    lpm: "your own shell as it is, with a prompt editor under it for agents",
    competitor: "a text editor for input, and output grouped into blocks",
  },
  {
    label: "Watching a session from somewhere else",
    lpm: "the free phone app, or a link to one tab",
    competitor: "Remote Control: a link that opens in any browser",
  },
  {
    label: "Signing up",
    lpm: "there's no account",
    competitor: "optional for the terminal",
  },
  {
    label: "Code and cost",
    lpm: "MIT, and nothing is paid",
    competitor: `${WARP_FACTS.license}; the terminal is free and AI plans start at ${WARP_FACTS.cheapestPlan}`,
  },
];

export default function Matrix() {
  return (
    <FeatureMatrix
      id="matrix"
      title="Warp and lpm, side by side"
      description="Thirteen rows. Warp is ahead on four: ARM builds, the number of agents it knows, an agent of its own, and the command line itself."
      competitorName="Warp"
      rows={ROWS}
      footnote={
        <>
          Two of these have a page of their own:{" "}
          <Link href={PORT_IN_USE_PATH} className={LINK}>
            finding what holds a port
          </Link>{" "}
          and{" "}
          <Link href={MOBILE_PATH} className={LINK}>
            the phone app
          </Link>
          . &ldquo;Not documented&rdquo; means Warp&apos;s docs don&apos;t
          mention it.
        </>
      }
    />
  );
}
