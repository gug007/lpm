import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// One agent in the project, a second in a worktree made for it, and that
// worktree's own services, so each half of the isolation is on screen.
export const WORKTREE_AGENTS_DEMO: PageDemo = {
  heading: "Give a second agent a worktree of its own",
  blurb: "This is lpm itself, running in your browser. Click any step.",
  lesson: "parallel-agents",
  tour: defineTour([
    "agent",
    {
      id: "prompt",
      title: "Prompt Claude Code",
      body: "It starts on the billing change in saas-app's own folder.",
    },
    {
      id: "copy",
      project: "saas-app",
      mode: "worktree",
      title: "Add a worktree",
      body: "Right-click saas-app and choose New worktree. It gets a branch and a folder, brings your .env files along, and Codex starts there.",
      leadMs: 8200,
      hint: {
        short: "Two agents, two branches",
        long: "Codex works on a branch of its own; Claude Code keeps going in saas-app.",
      },
    },
    {
      id: "start",
      title: "Start its services",
      body: "The worktree has its own Start button, so you can try Codex's version without touching the original.",
      leadMs: 5200,
    },
    {
      id: "openAgent",
      project: "saas-app",
      agent: "claude",
      title: "Check on Claude Code",
      body: "Its row in the sidebar jumps back to its tab. Neither agent can save over the other's files.",
      leadMs: 4200,
    },
  ]),
};
