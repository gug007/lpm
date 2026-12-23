import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

export const GHOSTTY_DEMO: PageDemo = {
  heading: "The part a terminal leaves to you",
  blurb: "This is lpm running in your browser, on sample data.",
  lesson: "start-project",
  tour: defineTour([
    {
      id: "start",
      title: "Bring up saas-app",
      body: "No tabs to open first. web and api start, and the dot in the sidebar turns green.",
    },
    {
      id: "shell",
      command: "git status",
      title: "Use the shell",
      body: "It's a normal shell in the project's folder, with the logs one tab away.",
    },
    {
      id: "agent",
      title: "Start Claude Code",
      body: "The same command you'd run in Ghostty, behind a button.",
    },
    {
      id: "prompt",
      title: "Send a prompt",
      body: "Look at the sidebar while it works: the state is there too, so you can leave the tab.",
    },
    {
      id: "openProject",
      project: "auth-service",
      title: "Jump to another repo",
      body: "saas-app stays up, and Claude Code carries on without you.",
    },
  ]),
};
