import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// An agent running an lpm command by itself: the issue it needs is behind a
// login, so it runs `lpm signin` and waits for the person to allow it.
export const AGENT_CLI_DEMO: PageDemo = {
  heading: "Watch Claude Code run an lpm command by itself",
  blurb: "This is lpm itself, running in your browser. Click a step to run it.",
  lesson: "claude-code-website-login",
  tour: defineTour(
    [
      "agent",
      {
        id: "prompt",
        text: "Read ACME-142 on Linear and fix the checkout bug",
        title: "Ask for the work",
        body: "The prompt doesn't mention lpm. Claude Code opens the issue, finds Linear signed out, and runs lpm signin.",
      },
      {
        id: "signin",
        site: "linear.app",
        title: "Allow what it asked for",
        body: "The command brings up a card in the app. You allow it, and Claude Code carries on from where it stopped.",
        hint: {
          short: "The command waited for you",
          long: "Claude Code ran lpm signin and waited. Now it is reading the issue.",
        },
      },
      {
        id: "copy",
        project: "saas-app",
        mode: "duplicate",
        title: "Make a copy for another agent",
        body: "You can do by hand what lpm duplicate does for an agent: a separate folder, with Codex started in it.",
        leadMs: 7600,
      },
    ],
    {
      hint: {
        short: "Open Claude Code to begin",
        long: "Open Claude Code, and watch it reach for lpm when it gets stuck.",
      },
      done: "Your own agents can do this after one click in lpm's settings.",
    },
  ),
};
