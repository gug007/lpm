import Link from "next/link";
import { FeatureMatrix, type MatrixRow } from "@/components/vs/feature-matrix";
import { STATUS_AGENT_GAPS, STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { AUTOMATIONS_PATH, SHARE_TERMINAL_PATH } from "@/lib/links";
import { CONDUCTOR_FACTS } from "@/lib/rival-facts";

const LINK =
  "font-medium underline underline-offset-2 hover:text-gray-900 dark:hover:text-white";

const ROWS: MatrixRow[] = [
  {
    label: "Desktop operating systems it ships for",
    lpm: "macOS 12 and later, Windows 11 x64 and x86-64 Linux (the last two in beta)",
    competitor: "macOS; Windows and Linux have a waitlist",
  },
  {
    label: "Where each agent's code lives",
    lpm: "a linked worktree on its own branch, or a full copy of the folder with its own Git history",
    competitor: "a workspace: its own branch and working tree",
  },
  {
    label: "One task sent to several agents in one step",
    lpm: "1–50 copies made together, the same prompt waiting in each",
    competitor: "a chat called a Conductor can start workspaces and agents for you; the API can script cloud ones",
  },
  {
    label: "Ignored files such as .env in a new checkout",
    lpm: ".env, *.local and key files copied by default; pick copy or symlink per file",
    competitor: ".env* copied by default; .worktreeinclude or settings change the list",
  },
  {
    label: "Ports when two copies run the same app",
    lpm: "checked at start — ask, free or fail per service — or, once you turn it on, moved up 100 for each copy",
    competitor: "ten set aside per workspace, starting at CONDUCTOR_PORT",
  },
  {
    label: "Dev servers declared once, run per service",
    lpm: "named services and profiles; start, stop or restart any one alone",
    competitor: "actions behind the Run button, after a setup script",
  },
  {
    label: "Agents it ships ready to launch",
    lpm: "one-click presets for Claude Code, Codex, OpenCode and Gemini CLI; anything else in a terminal tab",
    competitor: CONDUCTOR_FACTS.agents,
  },
  {
    label: "Live agent state at a glance",
    lpm: `Working, Needs you, Done or Problem on the tab and in the sidebar, for ${STATUS_AGENT_NAMES}. ${STATUS_AGENT_GAPS}`,
    competitor: "status indicators per workspace, a sidebar mark when one needs input, and completion sounds",
  },
  {
    label: "Comments on changed lines, handed to the agent",
    lpm: "comment on changed lines, then send every comment to one of the project's agents as one message",
    competitor: "comment on a line and it goes to the agent",
  },
  {
    label: "Pull request without leaving the app",
    lpm: "commit, push and open a GitHub PR or GitLab MR, text drafted by your agent CLI",
    competitor: "open the pull request, merge, then archive the workspace",
  },
  {
    label: "Workspaces on hosted machines",
    lpm: "none hosted; a Linux server or another computer of yours can be the host",
    competitor: `cloud workspaces on ${CONDUCTOR_FACTS.cloudPlans} plans`,
  },
  {
    label: "Teammates inside one workspace",
    lpm: "share one terminal tab by link; a guest types only while you allow it",
    competitor: "on paid plans: share a workspace link, see who is active, prompt together",
  },
  {
    label: "Agent runs on a timer or a trigger",
    lpm: "automations on your own machine: a schedule, failed CI, a crashed service or a finished agent",
    competitor: "routines, run in its cloud for Pro and Team users",
  },
  {
    label: "Phone app, and what it reaches",
    lpm: "the free lpm Link app on iPhone, iPad and Android: terminals, services, agents",
    competitor: "an iOS app: cloud workspaces, and the Mac's local ones through remote control",
  },
  {
    label: "Hooks for scripts and other agents",
    lpm: "the lpm CLI over a local socket, --json on most verbs, no key",
    competitor: "Conductor MCP, plus an HTTP API and CLI in beta for cloud workspaces, with an API key",
  },
  {
    label: "Settings a teammate gets from the repo",
    lpm: "an optional .lpm.yml you commit: services, profiles, actions",
    competitor: "settings stay on your Mac; .worktreeinclude is the file you share",
  },
  {
    label: "Signed in before the first agent starts",
    lpm: "only the agent CLIs you use; GitHub just for pull requests",
    competitor: "GitHub, checked with gh auth status, plus an agent login",
  },
  {
    label: "Source code, and what costs money",
    lpm: "MIT, every feature free",
    competitor: "no public source; cloud workspaces, routines, the API and shared workspaces are paid",
  },
];

export default function Matrix() {
  return (
    <FeatureMatrix
      id="matrix"
      title="Conductor and lpm, row by row"
      description="Eighteen rows. Three go to Conductor: ports set aside per workspace, hosted cloud workspaces, and teammates working in one workspace."
      competitorName="Conductor"
      rows={ROWS}
      footnote={
        <>
          Two lpm rows have a page of their own:{" "}
          <Link href={AUTOMATIONS_PATH} className={LINK}>
            agent runs on a schedule or a trigger
          </Link>{" "}
          and{" "}
          <Link href={SHARE_TERMINAL_PATH} className={LINK}>
            sharing a terminal tab by link
          </Link>
          .
        </>
      }
    />
  );
}
