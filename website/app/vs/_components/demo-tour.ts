import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// The rows every tool in the table answers differently, played out: the whole
// stack started at once, one process restarted, a second repo beside it.
export const HUB_DEMO: PageDemo = {
  heading: "Start the stack, restart one service, open a second project",
  blurb: "This is lpm itself, running in your browser. Click anything.",
  tour: defineTour([
    {
      id: "start",
      title: "Start the stack",
      body: "One click brings up web and api, each in a live tab of its own with its port.",
    },
    {
      id: "restartService",
      service: "api",
      title: "Restart one service",
      body: "Right-click api's tab and restart it. web keeps running.",
    },
    {
      id: "openProject",
      project: "auth-service",
      title: "Open a second project",
      body: "It sits in the same sidebar, and saas-app stays up behind it.",
    },
    {
      id: "start",
      title: "Run both at once",
      body: "server, postgres and redis come up too: two projects, every process in a tab of its own.",
    },
    {
      id: "openAgent",
      project: "docs-site",
      agent: "claude",
      title: "Jump to an agent",
      body: "Claude Code's row in the sidebar opens its tab, in the project it is working on.",
    },
  ]),
};
