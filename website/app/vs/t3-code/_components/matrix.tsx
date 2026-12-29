import Link from "next/link";
import { MUTED_LINK } from "@/components/prose";
import { FeatureMatrix, type MatrixRow } from "@/components/vs/feature-matrix";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { CHAT_VIEW_PATH, CLAUDE_ACCOUNTS_PATH } from "@/lib/links";
import { T3_CODE_FACTS } from "@/lib/rival-facts";

const LINK = `font-medium ${MUTED_LINK}`;

const ROWS: MatrixRow[] = [
  {
    label: "Where you talk to the agent",
    lpm: "in its own terminal, or a chat view of that same session",
    competitor: "in a chat thread T3 Code draws itself",
  },
  {
    label: "Commands and shortcuts from the agent's CLI",
    lpm: "all of them, because the CLI is what's running",
    competitor: "the ones T3 Code supports; others in one of its terminals",
  },
  {
    label: "Where the app itself runs",
    lpm: "macOS, Windows and Linux; a Linux server can do the work",
    competitor: "the same three, a server you start with one command, and a web app",
  },
  {
    label: "The project's dev servers",
    lpm: "listed for you when you add the folder, with their ports",
    competitor: T3_CODE_FACTS.devServers,
  },
  {
    label: "Bringing several servers up together",
    lpm: "Start runs them all, or a set you've named",
    competitor: "each action is one command; starting a group isn't documented",
  },
  {
    label: "Room for a second agent",
    lpm: "a new worktree, or the whole folder copied with uncommitted work in it",
    competitor: "a new worktree for the thread",
  },
  {
    label: "Your .env in that new folder",
    lpm: "copied over by default",
    competitor: "not documented; a setup action can create it",
  },
  {
    label: "One prompt, more than one model",
    lpm: "Run in duplicates: each copy gets its own agent and model",
    competitor: "pick several models, and each gets a thread and a worktree",
  },
  {
    label: "Which agents you can use",
    lpm: `any with a command line; live status for ${STATUS_AGENT_NAMES}`,
    competitor:
      "Claude Code, Codex, OpenCode, Grok Build, Antigravity, Kiro, Pi and more it has built in",
  },
  {
    label: "Reading changes and opening a pull request",
    lpm: true,
    competitor: true,
  },
  {
    label: "Work that starts by itself",
    lpm: "automations: a time, failed CI, a crashed server, an issue assigned to you",
    competitor: "scheduled tasks, and workflows you write in TypeScript, once you turn them on in Labs",
  },
  {
    label: "Away from the desk",
    lpm: "a free app for iPhone, iPad and Android, with alerts",
    competitor: "a free app for iPhone, iPad and Android; alerts need a T3 Connect sign-in",
  },
  {
    label: "Terms",
    lpm: "MIT, free, no account",
    competitor: "MIT, free, an account only for T3 Connect",
  },
];

export default function Matrix() {
  return (
    <FeatureMatrix
      id="matrix"
      title="T3 Code and lpm, one row at a time"
      description="Thirteen rows. They match on more than you'd expect. The first five are where they really part ways."
      competitorName="T3 Code"
      rows={ROWS}
      footnote={
        <>
          More on two of lpm&apos;s rows:{" "}
          <Link href={CHAT_VIEW_PATH} className={LINK}>
            the chat view
          </Link>{" "}
          and{" "}
          <Link href={CLAUDE_ACCOUNTS_PATH} className={LINK}>
            using more than one Claude account
          </Link>
          .
        </>
      }
    />
  );
}
