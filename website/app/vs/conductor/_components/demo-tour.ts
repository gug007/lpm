import { defineTour } from "@/components/home/tour";
import type { PageDemo } from "@/components/home/demo";

// Conductor's loop — agent, diff, commit, another checkout — with the
// services up first, the half Conductor leaves to a run script. The worktree
// comes last: it starts from the commit, so a diff read inside it is empty.
export const CONDUCTOR_DEMO: PageDemo = {
  heading:
    "Bring the stack up, hand Claude Code a task, read the diff, then give Codex a worktree",
  blurb: "The workspace loop, with the servers already running. Click any step.",
  lesson: "review-code-changes",
  tour: defineTour([
    {
      id: "start",
      title: "Start the services",
      body: "web and api start together, and each tab shows the port it took.",
    },
    "agent",
    {
      id: "prompt",
      title: "Give Claude Code the task",
      body: "The turn streams into its tab while the sidebar row reads Working.",
    },
    {
      id: "review",
      title: "Read what changed",
      body: "Its edits open as a diff in a tab of their own, before anything is committed.",
    },
    "commit",
    {
      id: "copy",
      project: "saas-app",
      mode: "worktree",
      title: "A second agent, a second checkout",
      body: "A new worktree of saas-app on a branch of its own, with Codex starting there, much as a new Conductor workspace would.",
      hint: {
        short: "One checkout per agent",
        long: "Codex works in the worktree; Claude Code keeps the original.",
      },
    },
  ]),
};
